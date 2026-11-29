export type JobType = 'fachada' | 'corporeos' | 'cajaluz' | 'neon';
export type FrontMaterial = 'acrilico' | 'alucobond' | 'acero';
export type LedMode = 'none' | 'front' | 'halo' | 'both';
export type LedColorKey =
  | 'cold'
  | 'warm'
  | 'orange'
  | 'blue'
  | 'red'
  | 'green'
  | 'magenta'
  | 'rgb'
  | 'custom';
export type PsuPreference = 'auto' | '5A' | '10A' | '20A' | '33A';
export type FloodlightMode = 'auto' | 'manual';
export type FloodlightTone = 'cold' | 'warm';
export type WallStyle = 'concrete' | 'dark' | 'wood';
