import { useCallback, useState } from "react";

/** A set of selected ids with helpers. Ids no longer in `available` are ignored by callers. */
export function useSelection<T extends string | number>() {
  const [selected, setSelected] = useState<Set<T>>(() => new Set());

  const toggle = useCallback((id: T) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAll = useCallback((ids: T[]) => {
    setSelected((prev) => (ids.length > 0 && ids.every((id) => prev.has(id)) ? new Set() : new Set(ids)));
  }, []);

  const set = useCallback((ids: T[]) => setSelected(new Set(ids)), []);
  const clear = useCallback(() => setSelected(new Set()), []);

  return { selected, toggle, toggleAll, set, clear };
}

/** Selected items that are still present in the current list. */
export function pick<T, K>(items: T[], selected: Set<K>, key: (item: T) => K): T[] {
  return items.filter((item) => selected.has(key(item)));
}
