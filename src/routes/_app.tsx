import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BottomNav } from "@/components/BottomNav";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { RecoveryScreen } from "@/components/RecoveryScreen";
import { checkStreakStatus } from "@/lib/revision-engine";
import { isQuietHours } from "@/lib/notifications";
import { playShatter } from "@/lib/fracture-sfx";
import { prefetchPdfEngine } from "@/lib/pdf-engine";
import { preloadStaticAssets } from "@/lib/asset-preload";
import { registerServiceWorker } from "@/lib/register-sw";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_app")({
  component: AppShell,
});

/** Run work off the critical render path (idle time, falling back to a timeout). */
function whenIdle(run: () => void, timeout = 2000) {
  const ric = (window as unknown as {
    requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
  }).requestIdleCallback;
  if (typeof ric === "function") ric(run, { timeout });
  else window.setTimeout(run, 300);
}

function AppShell() {
  const { session, loading, modalOpen, openAuthModal } = useAuth();
  // Hydration safeguard: every screen below reads localStorage-backed stores,
  // so we only render them after mount to guarantee server/client markup match.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
  if (!loading && !session && !modalOpen) openAuthModal("generic");
}, [loading, session, modalOpen, openAuthModal]);
```[span_5](start_span)[span_5](end_span)


  useEffect(() => {
    if (!mounted || loading || !session) return;
    // Streak/fracture evaluation + audio is gamification, never render-blocking.
    whenIdle(() => {
      const key = "ftlb.fractures.lastCheck";
      const now = Date.now();
      const midnight = new Date(now);
      midnight.setHours(0, 0, 0, 0);
      const last = Number(localStorage.getItem(key) ?? 0);
      const freshlyFractured = checkStreakStatus(now).broken;
      // Suppress the shatter alert during quiet hours (10PM–6AM).
      if (freshlyFractured.length > 0 && last < midnight.getTime() && !isQuietHours(now)) {
        playShatter();
      }
      localStorage.setItem(key, String(now));
    });
    // Warm the pdf.js chunk + worker so the first note opens instantly.
    prefetchPdfEngine();
    // Hold badges, shields and alarm sounds in local memory + offline cache.
    preloadStaticAssets();
    registerServiceWorker();
  }, [loading, mounted, session]);

  if (!mounted || loading) return <AuthLoadingScreen />;
  if (!session) return <AuthRequiredScreen onSignIn={() => openAuthModal("generic")} />;

  return (
    <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col bg-background">
      <main className="flex-1 pb-24">
        {mounted ? (
          <ErrorBoundary fallback={(_err, reset) => <RecoveryScreen onReset={reset} />}>
            <Outlet />
          </ErrorBoundary>
        ) : (
          <div className="flex min-h-[60vh] items-center justify-center">
            <div className="h-8 w-8 animate-pulse rounded-full bg-muted" aria-hidden />
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <div className="h-9 w-9 animate-spin rounded-full border-2 border-primary/25 border-t-primary" aria-hidden />
      <div>
        <p className="text-xs font-black uppercase tracking-[0.28em] text-primary">From The Last Bench</p>
        <p className="mt-2 text-sm text-muted-foreground">Preparing your study space…</p>
      </div>
    </div>
  );
}

function AuthRequiredScreen({ onSignIn }: { onSignIn: () => void }) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-background px-6 text-center">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-7 shadow-xl">
        <p className="text-xs font-black uppercase tracking-[0.28em] text-primary">From The Last Bench</p>
        <h1 className="mt-4 text-2xl font-black tracking-tight text-foreground">Your study space starts here</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Sign in or create an account to continue to your dashboard and study tools.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 w-full rounded-2xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition hover:opacity-90"
        >
          Continue to sign in
        </button>
      </div>
    </main>
  );
}
