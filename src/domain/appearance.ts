import { colour } from './theme';

export const presets = {
  Obsidian: colour.background, Midnight: '#101525', Amethyst: '#211629',
  'Blood Moon': '#261317', Emerald: '#10221C', 'Parchment Noir': '#241F19',
} as const;
export const appearanceKey = 'appearance';
export type Appearance = { background: string; wallpaper: string | null; dim: number; stars: boolean; reduced: boolean };
export const defaultAppearance: Appearance = { background: presets.Obsidian, wallpaper: null, dim: 0.8, stars: true, reduced: false };

export function validBackground(value: string) {
  if (!/^#[\da-f]{6}$/i.test(value)) return false;
  const [r, g, b] = [1, 3, 5].map(index => {
    const component = Number.parseInt(value.slice(index, index + 2), 16) / 255;
    return component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4;
  });
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) <= 0.055;
}

export function readAppearance(raw?: unknown): Appearance | null {
  if (typeof raw !== 'string') return null;
  try {
    const value = JSON.parse(raw) as Partial<Appearance> | null;
    if (!value || typeof value.background !== 'string' || !validBackground(value.background)
      || (value.wallpaper !== null && (typeof value.wallpaper !== 'string' || !/^[\w-]{1,80}\.[a-z\d]{1,10}$/i.test(value.wallpaper)))
      || typeof value.dim !== 'number' || !(value.dim >= 0.75 && value.dim <= 0.95)
      || typeof value.stars !== 'boolean' || typeof value.reduced !== 'boolean') return null;
    return { background: value.background, wallpaper: value.wallpaper, dim: value.dim, stars: value.stars, reduced: value.reduced };
  } catch { return null; }
}
