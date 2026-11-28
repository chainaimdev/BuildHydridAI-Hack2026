"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCurrentUser, useIsClient } from "@/lib/hooks";
import { WorkspaceShell } from "@/components/shell/WorkspaceShell";

export default function WorkspacePage() {
  const router = useRouter();
  const isClient = useIsClient();
  const user = useCurrentUser();

  useEffect(() => {
    if (isClient && !user) router.replace("/");
  }, [isClient, user, router]);

  if (!user) return null;
  return <WorkspaceShell user={user} />;
}
