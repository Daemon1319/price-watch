"use client";

import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

/** True only after hydration in the browser (React 19 external store pattern). */
export function useMounted(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
