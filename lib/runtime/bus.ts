/**
 * Tiny typed event bus. Every consumer (UI effects, alerts, speech, debug log)
 * reads match/viewer events through this one interface, so swapping the
 * client-side simulation for a real server feed is a single adapter change.
 */
export type Listener<E> = (e: E) => void;

export interface Bus<E> {
  emit: (e: E) => void;
  on: (fn: Listener<E>) => () => void;
}

export function createBus<E>(): Bus<E> {
  const listeners = new Set<Listener<E>>();
  return {
    emit: (e) => listeners.forEach((fn) => fn(e)),
    on: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
