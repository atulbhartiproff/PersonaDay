import { useEffect } from 'react';
import { AppState } from 'react-native';
import { subscribeDatabase } from '../data/database';
import { collectMedia } from '../services/media';
import { reconcileReminders } from '../services/reminders';
import { useLocalClock } from './useDiary';
import { showError } from '../components/diary/kit';

export function useDiaryMaintenance() {
  const clock = useLocalClock();
  useEffect(() => { void collectMedia().catch(showError); }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(() => { void reconcileReminders().catch(error => console.warn('PersonaDay reminders:', error)); }, 400);
    }
    schedule();
    const unsubscribe = subscribeDatabase(schedule);
    const listener = AppState.addEventListener('change', state => { if (state === 'active') schedule(); });
    return () => { clearTimeout(timer); unsubscribe(); listener.remove(); };
  }, [clock]);
}
