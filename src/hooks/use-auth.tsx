import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
  created_at: string;
  /** Optional role column on `profiles` ("admin" grants console access). */
  role?: string | null;
};

type AuthGateReason =
  | "bookmark"
  | "reward"
  | "habit"
  | "review"
  | "profile"
  | "generic";

export const GATE_COPY: Record<AuthGateReason, string> = {
  bookmark: "Sign in to bookmark chapters and sync them across devices.",
  reward: "Sign in to claim this reward and bank it to your record.",
  habit: "Sign in to save your habits and keep your streaks safe.",
  review: "Sign in to leave a review.",
  profile: "Sign in to manage your profile.",
  generic: "Sign in to continue.",
};

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  /** Global auth modal state */
  modalOpen: boolean;
  modalReason: AuthGateReason;
  openAuthModal: (reason?: AuthGateReason) => void;
  closeAuthModal: () => void;
  /** Returns true when signed in; otherwise opens the modal and returns false. */
  requireAuth: (reason?: AuthGateReason) => boolean;
  sendPhoneOtp: (phone: string) => Promise<string>;
  verifyPhoneOtp: (phone: string, token: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};


const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalReason, setModalReason] = useState<AuthGateReason>("generic");

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      return;
    }
    try {
      // `email` is no longer readable through the profiles table (it is private).
      // The signed-in user's own email comes from their session instead.
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_url, created_at")
        .eq("id", userId)
        .maybeSingle();
      setProfile(data ? ({ ...data, email: null } as Profile) : null);
    } catch (err) {
      console.error("[auth] failed to load profile", err);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    let active = true;

    // Supabase can land the user back on ANY route with an auth callback in the
    // URL (email confirmation, magic link, OAuth). Clean it up and send them to
    // a real screen instead of letting the router blow up on an unknown URL.
    const settleAuthCallback = () => {
      try {
        if (typeof window === "undefined") return;
        const { hash, search, pathname } = window.location;
        // The dedicated callback screen owns this flow — don't strip its URL.
        if (pathname === "/auth/callback") return;
        const params = new URLSearchParams(
          (hash.startsWith("#") ? hash.slice(1) : hash) || search.slice(1),
        );
        const isRecovery = params.get("type") === "recovery";
        const hasToken =
          params.has("access_token") ||
          params.has("code") ||
          params.has("token_hash") ||
          params.has("error_description");
        if (!hasToken) return;

        if (isRecovery) {
          if (pathname !== "/reset-password") {
            window.location.replace(`/reset-password${hash || ""}`);
          }
          return;
        }
        // Hand the confirmation link off to the callback screen, which signs
        // the user in before sending them to the app.
        window.location.replace(`/auth/callback${search || ""}${hash || ""}`);
      } catch (err) {
        console.error("[auth] callback handling failed", err);
      }
    };


    settleAuthCallback();

    let removeAppUrlListener: (() => void) | undefined;
    void (async () => {
      try {
        const cap = (
          window as unknown as {
            Capacitor?: { isNativePlatform?: () => boolean };
          }
        ).Capacitor;
        if (!cap?.isNativePlatform?.()) return;
        const capAppModule = "@capacitor/app";
        const { App } = await import(/* @vite-ignore */ capAppModule);
        const handle = await App.addListener("appUrlOpen", ({ url }) => {
          if (!active || !url) return;
          const parsed = new URL(url);
          const target = parsed.pathname.includes("reset-password")
            ? `/reset-password${parsed.search || ""}${parsed.hash || ""}`
            : `/auth/callback${parsed.search || ""}${parsed.hash || ""}`;
          window.location.replace(target);
        });
        removeAppUrlListener = () => {
          void handle.remove();
        };
      } catch {
        // Ignore on web or when @capacitor/app isn't bundled
      }
    })();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      try {
        if (!active) return;
        setSession(next);
        // Avoid calling other supabase methods inside the callback.
        setTimeout(() => {
          void loadProfile(next?.user?.id).catch((err) =>
            console.error("[auth] profile refresh failed", err),
          );
        }, 0);
      } catch (err) {
        console.error("[auth] onAuthStateChange handler failed", err);
      }
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setSession(data.session);
        return loadProfile(data.session?.user?.id);
      })
      .catch((err) => console.error("[auth] getSession failed", err))
      .finally(() => {
        if (active) setLoading(false);
      });

        return () => {
      active = false;
      removeAppUrlListener?.();
      try {
        sub.subscription.unsubscribe();
      } catch {
        /* ignore */
      }
    };
  }, [loadProfile]);

  const openAuthModal = useCallback((reason: AuthGateReason = "generic") => {
    setModalReason(reason);
    setModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => setModalOpen(false), []);

  const requireAuth = useCallback(
    (reason: AuthGateReason = "generic") => {
      if (session?.user) return true;
      openAuthModal(reason);
      return false;
    },
    [session, openAuthModal],
  );

    const syncCouncilProfile = useCallback(
    async (u: User | null, fullName?: string | null) => {
      if (!u) return;
      const resolvedName =
        (fullName ?? u.user_metadata?.full_name ?? "").trim() || null;
      try {
        const council = await import("@/lib/council-store");
        const maybeSync = (council as Record<string, unknown>).syncUserProfile;
        if (typeof maybeSync === "function") {
          await (
            maybeSync as (input: {
              id: string;
              fullName: string | null;
            }) => Promise<void> | void
          )({
            id: u.id,
            fullName: resolvedName,
          });
        }
      } catch {
        // Safe fallback if council-store exports a differently named sync helper
      }
    },
    [],
  );

  const sendPhoneOtp = useCallback(async (phone: string) => {
    const digits = phone.replace(/\D/g, "");
    const formatted = phone.trim().startsWith("+")
      ? `+${digits}`
      : digits.length === 10
        ? `+91${digits}`
        : `+${digits}`;
    const { error } = await supabase.auth.signInWithOtp({ phone: formatted });
    if (error) throw error;
    return formatted;
  }, []);

  const verifyPhoneOtp = useCallback(
    async (phone: string, token: string) => {
      const digits = phone.replace(/\D/g, "");
      const formatted = phone.trim().startsWith("+")
        ? `+${digits}`
        : digits.length === 10
          ? `+91${digits}`
          : `+${digits}`;
      const { data, error } = await supabase.auth.verifyOtp({
        phone: formatted,
        token: token.trim(),
        type: "sms",
      });
      if (error) throw error;
      if (data.session) {
        setSession(data.session);
        await loadProfile(data.session.user.id);
        await syncCouncilProfile(data.session.user);
      }
    },
    [loadProfile, syncCouncilProfile],
  );

  const refreshProfile = useCallback(
    () => loadProfile(session?.user?.id),
    [loadProfile, session?.user?.id],
  );

  const signOut = useCallback(async () => {
    try {
      if (typeof window !== "undefined") {
        localStorage.removeItem("ftlb.devpass.admin");
        localStorage.removeItem("isAdmin");
      }
    } catch {
      /* ignore */
    }
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      modalOpen,
      modalReason,
      openAuthModal,
      closeAuthModal,
      requireAuth,
      sendPhoneOtp,
      verifyPhoneOtp,
      refreshProfile,
      signOut,
    }),
    [
      session,
      profile,
      loading,
      modalOpen,
      modalReason,
      openAuthModal,
      closeAuthModal,
      requireAuth,
      sendPhoneOtp,
      verifyPhoneOtp,
      refreshProfile,
      signOut,
    ],
  );


  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Display initials for the avatar fallback. */
export function initialsFor(name?: string | null, email?: string | null): string {
  const source = (name ?? "").trim() || (email ?? "").split("@")[0] || "Student";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}
