import { useCallback, useEffect, useRef, useState } from 'react';

/** Loads data now and every `intervalMs`, so status pages stay live without a refresh. */
export function usePolling(loader, intervalMs = 15_000) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(async () => {
    try {
      setData(await loaderRef.current());
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    reload();
    const id = setInterval(() => document.visibilityState === 'visible' && reload(), intervalMs);
    return () => clearInterval(id);
  }, [reload, intervalMs]);

  return { data, error, loading: data === null && error === null, reload, setData };
}
