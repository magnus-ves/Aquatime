import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

const mem = new Map<string, unknown>();
const PREFIX = 'aquatime-cache:';

/**
 * Vis siste kjente data med en gang (fra minnet eller telefonen), og hent ferske data i bakgrunnen.
 * Appen føles da umiddelbar også på dårlig dekning i svømmehallen.
 */
export function useCached<T>(key: string, loader: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(() => mem.get(key) as T | undefined);
  const [loading, setLoading] = useState(false);
  const keyRef = useRef(key);
  keyRef.current = key;

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const fresh = await loader();
      if (keyRef.current !== key) return;
      mem.set(key, fresh); setData(fresh);
      AsyncStorage.setItem(PREFIX + key, JSON.stringify(fresh)).catch(() => {});
    } finally { setLoading(false); }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    if (mem.has(key)) setData(mem.get(key) as T);
    else {
      setData(undefined);
      AsyncStorage.getItem(PREFIX + key).then((raw) => {
        if (alive && raw && !mem.has(key)) { const v = JSON.parse(raw) as T; mem.set(key, v); setData(v); }
      }).catch(() => {});
    }
    reload();
    return () => { alive = false; };
  }, [key, reload]);

  return { data, setData, loading, reload };
}
