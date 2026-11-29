"use client";

import { useState } from "react";
import { ArrowRight, Cpu, Cloud, WifiOff, Loader2, Lock } from "lucide-react";
import { getServices } from "@/lib/firebase";
import { missingFirebaseConfig } from "@/lib/firebase/app";
import { appConfig } from "@/lib/config";
import { useCurrentUser } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { WorkspaceShell } from "@/components/shell/WorkspaceShell";

export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const user = useCurrentUser();

  // A build with no Firebase config cannot do anything real. Say so here, rather
  // than letting the first call fail somewhere the person will not see it.
  const missingConfig = appConfig.backend === "firebase" ? missingFirebaseConfig() : [];

  // Single page: once signed in, the app renders here (works on static hosts with no routing).
  if (user) return <WorkspaceShell user={user} />;

  return (
    <div className="grid min-h-full place-items-center px-6 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex items-center gap-2.5">
          <div className="grid size-8 place-items-center rounded-md bg-primary text-[14px] font-semibold text-primary-foreground">
            {appConfig.appName.slice(0, 1)}
          </div>
          <span className="text-[17px] font-semibold tracking-tight">{appConfig.appName}</span>
        </div>

        <div className="rounded-lg border border-border bg-surface p-7">
          <h1 className="text-[22px] font-semibold tracking-tight">Find the saree you remember. Your photo never leaves this device.</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
            Add a photo and what you remember. Gemini Nano turns them into a short wish on your laptop; sellers&apos; public videos are
            indexed by cloud Gemini; plain code matches the two.
          </p>

          <ul className="mt-5 space-y-2.5 text-[13.5px]">
            <li className="flex items-center gap-2.5">
              <Cpu className="size-4 text-local" /> Your photo and words: Gemini Nano on this device only
            </li>
            <li className="flex items-center gap-2.5">
              <Cloud className="size-4 text-cloud" /> Cloud Gemini only for sellers&apos; public videos
            </li>
            <li className="flex items-center gap-2.5">
              <Lock className="size-4 text-primary" /> The wish holds only fixed choices — no names, places or stories
            </li>
            <li className="flex items-center gap-2.5">
              <WifiOff className="size-4 text-muted-foreground" /> Search works offline and without Nano (manual chips)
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
            <p role="alert" className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-[12.5px] leading-relaxed text-danger">
              <span className="font-medium">Firebase is not configured.</span> Set {missingConfig.join(", ")} in{" "}
              <span className="font-mono">.env.local</span> and restart the dev server. The README has the full setup.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-[12.5px] leading-relaxed text-danger">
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
