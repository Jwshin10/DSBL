/** A minimal event source for telling screens that something changed. */
export type Signal<T = void> = {
  emit(value: T): void;
  subscribe(listener: (value: T) => void): () => void;
};

export function createSignal<T = void>(): Signal<T> {
  const listeners = new Set<(value: T) => void>();
  return {
    emit: (value) => [...listeners].forEach((listener) => listener(value)),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
