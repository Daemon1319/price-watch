"use client";

import { useEffect, useState } from "react";
import { getUserFacingError } from "@/lib/api/errors";

/**
 * When the last error carries retryAfterSeconds (e.g. 429), returns remaining
 * seconds until the user should retry.
 */
export function useRetryCooldown(error: unknown): number {
  const [tick, setTick] = useState<{ err: unknown; remaining: number }>({
    err: null,
    remaining: 0,
  });

  useEffect(() => {
    const seconds = error
      ? (getUserFacingError(error).retryAfterSeconds ?? 0)
      : 0;
    if (!error || seconds <= 0) return;

    const endsAt = Date.now() + seconds * 1000;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setTick({ err: error, remaining: left });
      if (left <= 0) {
        window.clearInterval(id);
      }
    }, 200);

    return () => window.clearInterval(id);
  }, [error]);

  const initial = error
    ? (getUserFacingError(error).retryAfterSeconds ?? 0)
    : 0;
  if (!error || initial <= 0) return 0;
  return tick.err === error ? tick.remaining : initial;
}
