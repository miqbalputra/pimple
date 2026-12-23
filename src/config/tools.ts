export interface ToolConfig {
  id: string;
  name: string;
  description: string;
  price: number;
  icon: string;
  sweetSpotBonus: number;
  extrudeSpeedMult: number;
  damageResist: number;
  pressureControl: number;
}

export const TOOLS: ToolConfig[] = [
  {
    id: 'fingers',
    name: 'Jari Tangan',
    description: 'Alat bawaan. Kontrol tekanan natural, sweet spot standar.',
    price: 0,
    icon: '✋',
    sweetSpotBonus: 0,
    extrudeSpeedMult: 1,
    damageResist: 0,
    pressureControl: 1,
  },
  {
    id: 'tweezers',
    name: 'Pinset Presisi',
    description: 'Sweet spot +40% lebih lebar. Ekstraksi lebih lambat tapi aman.',
    price: 150,
    icon: '⚕️',
    sweetSpotBonus: 0.4,
    extrudeSpeedMult: 0.7,
    damageResist: 0.3,
    pressureControl: 1.3,
  },
  {
    id: 'loop-extractor',
    name: 'Loop Extractor',
    description: 'Ekstraksi +60% lebih cepat. Sweet spot lebih sempit, butuh tangan stabil.',
    price: 400,
    icon: '⭕',
    sweetSpotBonus: -0.15,
    extrudeSpeedMult: 1.6,
    damageResist: 0.1,
    pressureControl: 0.8,
  },
  {
    id: 'sterile-needle',
    name: 'Jarum Steril',
    description: 'Pop instan di tekanan awal. Risiko damage tinggi jika terlalu dalam.',
    price: 800,
    icon: '💉',
    sweetSpotBonus: 0.1,
    extrudeSpeedMult: 2.2,
    damageResist: -0.2,
    pressureControl: 0.6,
  },
  {
    id: 'pro-extractor',
    name: 'Pro Extractor X',
    description: 'Alat profesional. Semua statistik meningkat signifikan.',
    price: 2000,
    icon: '🏆',
    sweetSpotBonus: 0.5,
    extrudeSpeedMult: 1.4,
    damageResist: 0.5,
    pressureControl: 1.5,
  },
];

export function getTool(id: string): ToolConfig {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}
