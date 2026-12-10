import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * false in the server HTML and during hydration, true once React handles events. Forms whose submit
 * is a JS handler disable their button until then: an earlier click would make the browser post the
 * form itself, reload the page and drop what was typed.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}
