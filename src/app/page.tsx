"use client";

import { useState } from "react";
import { ArrowRight, Cloud, Cpu, Loader2, Lock, WifiOff } from "lucide-react";
import { getServices } from "@/lib/firebase";
import { missingFirebaseConfig } from "@/lib/firebase/app";
import { appConfig } from "@/lib/config";
import { useCurrentUser } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { ThemeSwitch } from "@/components/shell/ThemeSwitch";
import { WorkspaceShell } from "@/components/shell/WorkspaceShell";

/**
 * Sign-in. The reference design has no sign-in screen, so this is built from
 * its vocabulary: Playfair headline, paper ground, one plum action.
 *
 * All of the behaviour is unchanged — anonymous sign-in through the auth
 * service, the missing-config guard that names the absent env vars, and the
 * single page that becomes the workspace once signed in (so a static host with
 * no routing still works).
 */
export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const user = useCurrentUser();

  // A build with no Firebase config cannot do anything real. Say so here, rather
  // than letting the first call fail somewhere the person will not see it.
  const missingConfig = appConfig.backend === "firebase" ? missingFirebaseConfig() : [];

  if (user) return <WorkspaceShell user={user} />;

  const name = appConfig.appName.trim();
  const cut = name.lastIndexOf(" ");

  return (
    <div className="grid min-h-full place-items-center px-6 py-12">
      <div className="w-full max-w-[460px]">
        {/* Stacked: with thirteen palettes the switch is wider than this
            460px column, so it gets its own row under the brand. */}
        <div className="mb-8 flex flex-col items-start gap-3">
          <span className="font-display text-[27px] font-semibold tracking-[-0.6px]">
            {cut > 0 ? name.slice(0, cut) : name}
            {cut > 0 && <span className="text-accent"> {name.slice(cut + 1)}</span>}
          </span>
          <ThemeSwitch />
        </div>

        <div className="rounded-card border border-border bg-surface p-7 shadow-card">
          <p className="text-[10px] font-bold uppercase tracking-[1.8px] text-accent">Firebase AI Logic · hybrid inference</p>
          <h1 className="mt-3 font-display text-[29px] font-semibold leading-[1.1] tracking-[-0.8px]">
            Find the saree you remember. Your photo never leaves this device.
          </h1>
          <p className="mt-3 leading-[1.65] text-muted-foreground">
            Add a photo and what you remember. Gemini Nano turns them into a short wish on your laptop; sellers&apos; public videos are
            indexed by cloud Gemini; plain code matches the two.
          </p>

          <ul className="mt-6 space-y-3 text-[13.5px]">
            <li className="flex items-center gap-2.5">
              <Cpu className="size-4 shrink-0 text-local" /> Your photo and words: Gemini Nano on this device only
            </li>
            <li className="flex items-center gap-2.5">
              <Cloud className="size-4 shrink-0 text-cloud" /> Cloud Gemini only for sellers&apos; public videos
            </li>
            <li className="flex items-center gap-2.5">
              <Lock className="size-4 shrink-0 text-accent" /> The wish holds only fixed choices — no names, places or stories
            </li>
            <li className="flex items-center gap-2.5">
              <WifiOff className="size-4 shrink-0 text-muted-foreground" /> Search works offline and without Nano (manual chips)
            </li>
          </ul>

          <Button
            size="lg"
            className="mt-7 w-full"
            disabled={busy || missingConfig.length > 0}
            onClick={async () => {
              setError(null);
              setBusy(true);
              try {
                await getServices().auth.signInAsDemoUser();
                // On success this page re-renders as the workspace, so `busy` is
                // intentionally left set; only a failure has to clear it.
              } catch (e) {
                setBusy(false);
                setError(e instanceof Error ? e.message : "Sign-in failed.");
              }
            }}
          >
            {busy ? <Loader2 className="animate-spin" /> : null}
            Continue anonymously
            {!busy && <ArrowRight />}
          </Button>

          {missingConfig.length > 0 && (
            <p role="alert" className="mt-3 rounded-[9px] bg-danger-soft px-3 py-2 text-[12.5px] leading-relaxed text-danger">
              <span className="font-semibold">Firebase is not configured.</span> Set {missingConfig.join(", ")} in{" "}
              <span className="font-mono">.env.local</span> and restart the dev server. The README has the full setup.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 rounded-[9px] bg-danger-soft px-3 py-2 text-[12.5px] leading-relaxed text-danger">
              {error}
            </p>
          )}
          <p className="mt-3 text-center text-[12px] text-muted-foreground">
            Anonymous sign-in. Approval signs test-mode mandates only; no payment is taken.
          </p>
        </div>
      </div>
    </div>
  );
}
