import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { databaseRevision, subscribeDatabase } from '../data/database';
import { getDateKey } from '../utils/calendar';

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';

const noSubscription = () => () => {};
const zero = () => 0;
export const useDatabaseRevision = () => useSyncExternalStore(subscribeDatabase, databaseRevision);

export function useQuery<T>(load: () => Promise<T>, watch = true) {
  const revision = useSyncExternalStore(watch ? subscribeDatabase : noSubscription, watch ? databaseRevision : zero);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ load: typeof load; revision: number; attempt: number; data?: T; error?: string }>();
  useEffect(() => {
    let active = true;
    load().then(
      data => { if (active) setState({ load, revision, attempt, data }); },
      error => { if (active) setState({ load, revision, attempt, error: errorMessage(error) }); },
    );
    return () => { active = false; };
  }, [load, revision, attempt]);
  const current = state?.load === load && state.revision === revision && state.attempt === attempt ? state : undefined;
  return { data: current?.data, previous: state?.load === load ? state.data : undefined, error: current?.error, loading: !current, retry: () => setAttempt(n => n + 1) };
}

function localClock() {
  const date = new Date();
  return { day: getDateKey(date), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, offset: date.getTimezoneOffset() };
}
export function useLocalClock() {
  const [clock, setClock] = useState(localClock);
  useEffect(() => {
    const update = () => {
      const next = localClock();
      setClock(previous => previous.day === next.day && previous.zone === next.zone && previous.offset === next.offset ? previous : next);
    };
    const listener = AppState.addEventListener('change', state => { if (state === 'active') update(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') update(); }, 1000);
    return () => { clearInterval(timer); listener.remove(); };
  }, []);
  return clock;
}
