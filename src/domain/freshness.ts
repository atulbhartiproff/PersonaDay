import { getDayDifference, parseDateKey } from '../utils/calendar';

export const tiers = [
  { min: 0, label: 'Recent', colour: '#22C55E' },
  { min: 7, label: 'Some time', colour: '#3B82F6' },
  { min: 14, label: 'Quite a while', colour: '#EAB308' },
  { min: 21, label: 'Growing distant', colour: '#F97316' },
  { min: 28, label: 'Neglected', colour: '#EF4444' },
  { min: 35, label: 'Fading bond', colour: '#A855F7' },
  { min: 42, label: 'Dormant', colour: '#09090B' },
];

export function freshness(last: number | null, today: string) {
  const days = last === null ? null : Math.max(0, getDayDifference(new Date(last), parseDateKey(today)));
  const tier = days === null ? undefined : tiers[Math.min(6, Math.floor(days / 7))];
  return { days, tier, label: tier?.label ?? 'No interactions yet' };
}
