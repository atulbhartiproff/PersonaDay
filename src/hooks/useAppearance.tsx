import { createContext, use, useMemo, type ReactNode } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { appearanceKey, defaultAppearance, readAppearance } from '../domain/appearance';
import { getAppPreference } from '../data/preferences';
import { useQuery } from './useDiary';

const Context = createContext(defaultAppearance);
const loadAppearance = () => getAppPreference(appearanceKey);
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const query = useQuery(loadAppearance);
  const raw = query.data ?? query.previous;
  const settings = useMemo(() => readAppearance(raw) ?? defaultAppearance, [raw]);
  return <Context.Provider value={settings}>{children}</Context.Provider>;
}
export const useAppearance = () => use(Context);
export function useCalmMotion() {
  const system = useReducedMotion();
  const settings = useAppearance();
  return system || settings.reduced;
}
