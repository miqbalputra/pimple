export type PimpleRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type PimpleShape = 'open-comedo' | 'closed-bump' | 'inflamed' | 'deep-cyst' | 'giant-pore';

export type SebumStyle = 'solid-cylinder' | 'creamy-liquid' | 'pus-mix' | 'ribbon-layered' | 'worm-solid';

export interface PimpleTypeConfig {
  id: string;
  name: string;
  description: string;
  rarity: PimpleRarity;
  shape: PimpleShape;
  sebumStyle: SebumStyle;

  // Visual
  radiusRange: [number, number];
  bumpHeight: number;
  redness: number;
  skinToneShift: number;
  sebumColors: string[];
  sebumHighlight: string;
  coreColor: string;
  hasVisibleCore: boolean;

  // Physics / gameplay
  viscosity: number;
  maxLengthMm: number;
  sweetSpot: [number, number];
  pressureResistance: number;
  breakThreshold: number;
  extrudeSpeed: number;
  rootIntactChance: number;

  // Scoring
  basePointPerMm: number;
  spawnWeight: number;
  minLevel: number;

  // Audio
  popFrequency: number;
  popDuration: number;
  squelchTone: number;
}

export const PIMPLE_TYPES: PimpleTypeConfig[] = [
  {
    id: 'blackhead',
    name: 'Blackhead',
    description: 'Komedo hitam — sumbatan keras berbentuk silinder, padat dan tidak mudah putus.',
    rarity: 'common',
    shape: 'open-comedo',
    sebumStyle: 'solid-cylinder',
    radiusRange: [20, 30],
    bumpHeight: 0.15,
    redness: 0.1,
    skinToneShift: 0,
    sebumColors: ['#3a2a1a', '#5c4326', '#8a6a3a', '#c9a86a'],
    sebumHighlight: '#e8d5a8',
    coreColor: '#1a120a',
    hasVisibleCore: true,
    viscosity: 0.85,
    maxLengthMm: 22,
    sweetSpot: [0.35, 0.65],
    pressureResistance: 0.5,
    breakThreshold: 0.9,
    extrudeSpeed: 1.1,
    rootIntactChance: 0.7,
    basePointPerMm: 10,
    spawnWeight: 30,
    minLevel: 1,
    popFrequency: 180,
    popDuration: 0.08,
    squelchTone: 220,
  },
  {
    id: 'whitehead',
    name: 'Whitehead',
    description: 'Komedo putih — cairan krem kental yang melesat keluar saat tekanan awal pecah.',
    rarity: 'common',
    shape: 'closed-bump',
    sebumStyle: 'creamy-liquid',
    radiusRange: [16, 24],
    bumpHeight: 0.35,
    redness: 0.15,
    skinToneShift: 0.05,
    sebumColors: ['#f5f0e1', '#ece2c8', '#ddd0a8', '#f8f4e8'],
    sebumHighlight: '#ffffff',
    coreColor: '#f0e8d0',
    hasVisibleCore: false,
    viscosity: 0.4,
    maxLengthMm: 14,
    sweetSpot: [0.3, 0.7],
    pressureResistance: 0.3,
    breakThreshold: 0.75,
    extrudeSpeed: 1.8,
    rootIntactChance: 0.5,
    basePointPerMm: 15,
    spawnWeight: 28,
    minLevel: 1,
    popFrequency: 320,
    popDuration: 0.05,
    squelchTone: 400,
  },
  {
    id: 'pustule',
    name: 'Pustule',
    description: 'Jerawat nanah — benjolan merah meradang dengan puncak kuning/putih.',
    rarity: 'uncommon',
    shape: 'inflamed',
    sebumStyle: 'pus-mix',
    radiusRange: [26, 38],
    bumpHeight: 0.5,
    redness: 0.55,
    skinToneShift: 0.1,
    sebumColors: ['#f0e68c', '#e8d878', '#fff8dc', '#d4c05a', '#f5ecc8'],
    sebumHighlight: '#fffbe8',
    coreColor: '#e8d870',
    hasVisibleCore: true,
    viscosity: 0.55,
    maxLengthMm: 28,
    sweetSpot: [0.4, 0.6],
    pressureResistance: 0.6,
    breakThreshold: 0.85,
    extrudeSpeed: 1.3,
    rootIntactChance: 0.6,
    basePointPerMm: 25,
    spawnWeight: 22,
    minLevel: 2,
    popFrequency: 240,
    popDuration: 0.1,
    squelchTone: 280,
  },
  {
    id: 'cystic',
    name: 'Cystic / Deep Sebum',
    description: 'Kista dalam — lemak sangat panjang, berulir ribbon-like, butuh tekanan bertahap.',
    rarity: 'rare',
    shape: 'deep-cyst',
    sebumStyle: 'ribbon-layered',
    radiusRange: [38, 54],
    bumpHeight: 0.7,
    redness: 0.7,
    skinToneShift: 0.15,
    sebumColors: ['#f5f0e1', '#e8dcc0', '#d4c8a0', '#c8b890', '#b8a878', '#e8e0d0'],
    sebumHighlight: '#fff8ec',
    coreColor: '#d8ccb0',
    hasVisibleCore: false,
    viscosity: 0.7,
    maxLengthMm: 55,
    sweetSpot: [0.45, 0.55],
    pressureResistance: 0.85,
    breakThreshold: 0.95,
    extrudeSpeed: 0.8,
    rootIntactChance: 0.75,
    basePointPerMm: 50,
    spawnWeight: 12,
    minLevel: 4,
    popFrequency: 140,
    popDuration: 0.15,
    squelchTone: 180,
  },
  {
    id: 'dilated-pore',
    name: 'Dilated Pore of Winer',
    description: 'Pori raksasa langka — sumbatan "cacing" padat yang sangat panjang. JACKPOT!',
    rarity: 'legendary',
    shape: 'giant-pore',
    sebumStyle: 'worm-solid',
    radiusRange: [52, 72],
    bumpHeight: 0.4,
    redness: 0.3,
    skinToneShift: 0.05,
    sebumColors: ['#4a3820', '#6b5232', '#8a6a42', '#a88858', '#c8a878', '#5c4628'],
    sebumHighlight: '#d8c8a8',
    coreColor: '#2a1e10',
    hasVisibleCore: true,
    viscosity: 0.95,
    maxLengthMm: 90,
    sweetSpot: [0.48, 0.58],
    pressureResistance: 1.0,
    breakThreshold: 1.0,
    extrudeSpeed: 0.6,
    rootIntactChance: 0.85,
    basePointPerMm: 100,
    spawnWeight: 3,
    minLevel: 6,
    popFrequency: 100,
    popDuration: 0.2,
    squelchTone: 120,
  },
];

export function getPimpleType(id: string): PimpleTypeConfig {
  const t = PIMPLE_TYPES.find((p) => p.id === id);
  if (!t) throw new Error(`Unknown pimple type: ${id}`);
  return t;
}

export function pickRandomPimpleType(playerLevel: number, luckBonus = 0): PimpleTypeConfig {
  const eligible = PIMPLE_TYPES.filter((p) => p.minLevel <= playerLevel);
  const weighted = eligible.map((p) => {
    let w = p.spawnWeight;
    if (p.rarity === 'rare') w *= 1 + luckBonus;
    if (p.rarity === 'legendary') w *= 1 + luckBonus * 2;
    return { config: p, weight: w };
  });
  const total = weighted.reduce((s, w) => s + w.weight, 0);
  let roll = Math.random() * total;
  for (const w of weighted) {
    roll -= w.weight;
    if (roll <= 0) return w.config;
  }
  return weighted[weighted.length - 1].config;
}

export const RARITY_COLORS: Record<PimpleRarity, string> = {
  common: '#9aa5b1',
  uncommon: '#4ade80',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#fbbf24',
};

export const RARITY_LABELS: Record<PimpleRarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
};
