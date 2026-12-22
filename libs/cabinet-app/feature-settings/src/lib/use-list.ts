import { ApiError } from '@org/cabinet-app-data-access';
import { useCallback, useEffect, useState } from 'react';

export type ListState<T> =
  | { status: 'loading' }
  | { status: 'error'; code: string }
  | { status: 'ready'; items: T[] };

export function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'generic';
}

/** Loads a list once and again on `reload`, after a save. */
export function useList<T>(load: () => Promise<T[]>) {
  const [state, setState] = useState<ListState<T>>({ status: 'loading' });

  const reload = useCallback(() => {
    let active = true;
    load()
      .then((items) => active && setState({ status: 'ready', items }))
      .catch(
        (err: unknown) =>
          active && setState({ status: 'error', code: codeOf(err) }),
      );
    return () => {
      active = false;
    };
  }, [load]);

  useEffect(() => reload(), [reload]);
  return { state, reload };
}
