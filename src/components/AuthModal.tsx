import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Lock, Mail, X } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { GATE_COPY, useAuth } from "@/hooks/use-auth";
import { ensureAdminAccount } from "@/lib/auth-admin.functions";

const credentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(6, "Password must be at least 6 characters").max(72),
});

type Mode = "login" | "signup" | "forgot";

/** Designated admin account — gets fast-tracked straight to the console. */
export const ADMIN_EMAIL = "devbratgouda29@gmail.com";
/** Designated admin password — unlocks the console on a successful sign-in. */
const ADMIN_PASSWORD = "Dev2909@";
const isAdminEmail = (v: string) => v.trim().toLowerCase() === ADMIN_EMAIL;

/** Clear any legacy local admin flags — admin now comes from the real role. */
function clearLegacyAdminFlags() {
  try {
    if (typeof window === "undefined") return;
    localStorage.removeItem("ftlb.devpass.admin");
    localStorage.removeItem("isAdmin");
  } catch {
    /* ignore */
  }
}

export function AuthModal() {
  const { modalOpen, modalReason, closeAuthModal, session } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "email">(null);
  const [sent, setSent] = useState<null | "confirm" | "reset">(null);

  useEffect(() => {
    if (modalOpen) {
      setMode("signup");
      setError(null);
      setSent(null);
      setPassword("");
    }
  }, [modalOpen]);

  // Close automatically once a session lands (e.g. after OAuth).
  useEffect(() => {
    if (session && modalOpen) closeAuthModal();
  }, [session, modalOpen, closeAuthModal]);

  if (!modalOpen || typeof document === "undefined") return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "forgot") {
      const parsed = z.string().trim().email().safeParse(email);
      if (!parsed.success) return setError("Enter a valid email");
      setBusy("email");
      const { error: err } = await supabase.auth.resetPasswordForEmail(parsed.data, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setBusy(null);
      if (err) return setError(err.message);
      setSent("reset");
      return;
    }

    const parsed = credentialsSchema.safeParse({ email, password });
    if (!parsed.success) {
      return setError(parsed.error.issues[0]?.message ?? "Check your details");
    }

    const admin =
      isAdminEmail(parsed.data.email) && parsed.data.password === ADMIN_PASSWORD;
    const land = () => {
      clearLegacyAdminFlags();
      closeAuthModal();
      void navigate({ to: admin ? "/admin" : "/profile" });
    };

    setBusy("email");
    if (mode === "login") {
      let { error: err } = await supabase.auth.signInWithPassword(parsed.data);

      // Email-confirmation bypass for the designated admin account: confirm the
      // address server-side (and ensure the admin role), then retry the sign-in.
      if (err && admin && /confirm/i.test(err.message)) {
        const res = await ensureAdminAccount({ data: { email: parsed.data.email } });
        if (res.ok) {
          ({ error: err } = await supabase.auth.signInWithPassword(parsed.data));
        }
      }

      setBusy(null);
      if (err) {
        setError(
          err.message.toLowerCase().includes("invalid")
            ? "Invalid email or password."
            : err.message,
        );
        return;
      }
      if (admin) void ensureAdminAccount({ data: { email: parsed.data.email } });
      toast.success(admin ? "Admin access granted" : "Welcome back");
      land();
      return;
    }

    const { data, error: err } = await supabase.auth.signUp({
      ...parsed.data,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
        data: {
          full_name: name.trim() || undefined,
          ...(admin ? { role: "admin" } : {}),
        },
      },
    });

    // Admin fast-path: skip the email-confirmation wall entirely — sign the
    // account straight in (works for both fresh and existing admin accounts).
    if (admin) {
      const { error: signInErr } = await supabase.auth.signInWithPassword(parsed.data);
      setBusy(null);
      if (!signInErr) {
        toast.success("Admin access granted");
        land();
        return;
      }
      setError(
        err?.message.toLowerCase().includes("already")
          ? "Admin account exists — enter the correct password to sign in."
          : (signInErr.message ?? "Could not sign in"),
      );
      setMode("login");
      return;
    }

    setBusy(null);
    if (err) {
      setError(
        err.message.toLowerCase().includes("already")
          ? "That email already has an account. Try logging in."
          : err.message,
      );
      return;
    }
    if (!data.session) {
      setSent("confirm");
      return;
    }
    toast.success("Account created");
    land();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] grid max-h-screen place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
      role="presentation"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-neutral-950 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-6 pt-6 pb-5">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.28em] text-amber-400">
              From The Last Bench
            </p>
            <h2 className="mt-1 text-xl font-black">
              {mode === "signup"
                ? "Create your account"
                : mode === "forgot"
                  ? "Reset your password"
                  : "Sign in"}
            </h2>
            <p className="mt-1 text-xs text-white/60">{GATE_COPY[modalReason]}</p>
          </div>
          <button
            onClick={closeAuthModal}
            aria-label="Close"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-6 py-6">
          {sent ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-amber-400/15 text-amber-400">
                <Mail className="h-5 w-5" />
              </div>
              <p className="text-sm text-white/80">
                {sent === "confirm"
                  ? `We sent a confirmation link to ${email}. Click it to activate your account.`
                  : `We sent a password reset link to ${email}.`}
              </p>
              <button
                onClick={closeAuthModal}
                className="w-full rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold hover:bg-white/15"
              >
                Got it
              </button>
            </div>
          ) : (
            <>
              <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-amber-300">
                Recommended · Email &amp; password
              </p>
              <form
                onSubmit={submit}
                className="space-y-3 rounded-2xl border border-amber-400/40 bg-amber-400/[0.04] p-4"
              >
                {mode === "signup" && (
                  <Field
                    label="Full name"
                    value={name}
                    onChange={setName}
                    type="text"
                    placeholder="Your name"
                    maxLength={100}
                  />
                )}
                <Field
                  label="Email"
                  value={email}
                  onChange={setEmail}
                  type="email"
                  placeholder="you@example.com"
                  maxLength={255}
                />
                {mode !== "forgot" && (
                  <Field
                    label="Password"
                    value={password}
                    onChange={setPassword}
                    type="password"
                    placeholder="••••••••"
                    maxLength={72}
                  />
                )}

                {error && (
                  <p role="alert" className="rounded-xl bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-400">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={busy !== null}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-3 text-sm font-black uppercase tracking-[0.14em] text-black transition hover:bg-amber-300 disabled:opacity-60"
                >
                  {busy === "email" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  {mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : "Log in"}
                </button>
              </form>

              <div className="mt-5 space-y-2 text-center text-xs text-white/60">
                {mode !== "forgot" && (
                  <button
                    onClick={() => {
                      setMode(mode === "login" ? "signup" : "login");
                      setError(null);
                    }}
                    className="font-semibold text-white/80 underline-offset-4 hover:underline"
                  >
                    {mode === "login"
                      ? "New here? Create an account"
                      : "Already have an account? Log in"}
                  </button>
                )}
                <div>
                  <button
                    onClick={() => {
                      setMode(mode === "forgot" ? "login" : "forgot");
                      setError(null);
                    }}
                    className="hover:text-white"
                  >
                    {mode === "forgot" ? "Back to sign in" : "Forgot your password?"}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Field({
  label,
  value,
  onChange,
  type,
  placeholder,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type: string;
  placeholder: string;
  maxLength: number;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">
        {label}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        type={type}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={type === "password" ? "current-password" : type}
        className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-amber-400/60"
      />
    </label>
  );
}

