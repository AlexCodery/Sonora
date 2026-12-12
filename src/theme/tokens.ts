export const SONORA_COLORS = {
  bg: '#0B0D0C',
  surface: '#151917',
  elevated: '#1E2421',
  border: '#2A312D',
  accent: '#4E9F68',
  lime: '#76B947',
  accentSoft: '#183322',
  text: '#F3F5F4',
  muted: '#9AA59F',
  subtle: '#66706B',
  danger: '#D96B6B',
} as const;

const FALLBACK_ART_TINTS = [
  { bg: '#18241D', icon: '#5AA874' },
  { bg: '#1C2218', icon: '#76B947' },
  { bg: '#162024', icon: '#5B9AA8' },
  { bg: '#211E19', icon: '#A8945A' },
  { bg: '#1D1A24', icon: '#8A7CB8' },
] as const;

/**
 * Returns a deterministic charcoal/forest tint pair for tracks or albums missing artwork.
 */
export function getFallbackArtTint(seed: string): { bg: string; icon: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_ART_TINTS[hash % FALLBACK_ART_TINTS.length];
}
