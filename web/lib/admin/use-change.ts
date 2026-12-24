"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { type AdminFailure, type AdminResult, adminSend } from "./client";

/** Sends one change at a time and then shows the page with the saved data. */
export function useChange() {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<AdminFailure | null>(null);

  async function change<T>(...request: Parameters<typeof adminSend>): Promise<AdminResult<T>> {
    setSending(true);
    setFailure(null);
    const result = await adminSend<T>(...request);
    setSending(false);
    if (!result.ok) setFailure(result);
    // After a refusal the page may be out of date, so it is refreshed as well.
    if (result.ok || result.code === "status_changed") startRefresh(() => router.refresh());
    return result;
  }

  return { change, busy: sending || refreshing, failure };
}
