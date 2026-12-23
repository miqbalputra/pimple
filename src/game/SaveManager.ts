const SAVE_KEY = 'pimplepopper_save_v1';

export interface PlayerSave {
  totalScore: number;
  totalLengthMm: number;
  totalExtractions: number;
  coins: number;
  playerLevel: number;
  highScore: number;
  bestCombo: number;
  ownedTools: string[];
  equippedTool: string;
  pimpleCounts: Record<string, number>;
  achievements: string[];
  totalDamageEvents: number;
  perfectExtractions: number;
}

const DEFAULT_SAVE: PlayerSave = {
  totalScore: 0,
  totalLengthMm: 0,
  totalExtractions: 0,
  coins: 0,
  playerLevel: 1,
  highScore: 0,
  bestCombo: 1,
  ownedTools: ['fingers', 'tweezers'],
  equippedTool: 'tweezers',
  pimpleCounts: {},
  achievements: [],
  totalDamageEvents: 0,
  perfectExtractions: 0,
};

export class SaveManager {
  private data: PlayerSave;

  constructor() {
    this.data = this.load();
  }

  private load(): PlayerSave {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlayerSave>;
        return { ...DEFAULT_SAVE, ...parsed };
      }
    } catch {
      // corrupted save, start fresh
    }
    return { ...DEFAULT_SAVE };
  }

  save(): void {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // storage full or unavailable
    }
  }

  get snapshot(): Readonly<PlayerSave> {
    return { ...this.data };
  }

  addExtractionResult(result: {
    score: number;
    lengthMm: number;
    coins: number;
    pimpleId: string;
    combo: number;
    damageEvents: number;
    perfect: boolean;
  }): { leveledUp: boolean; newLevel: number; newAchievements: string[] } {
    this.data.totalScore += result.score;
    this.data.totalLengthMm += result.lengthMm;
    this.data.totalExtractions += 1;
    this.data.coins += result.coins;
    this.data.highScore = Math.max(this.data.highScore, result.score);
    this.data.bestCombo = Math.max(this.data.bestCombo, result.combo);
    this.data.totalDamageEvents += result.damageEvents;
    if (result.perfect) this.data.perfectExtractions += 1;

    this.data.pimpleCounts[result.pimpleId] =
      (this.data.pimpleCounts[result.pimpleId] ?? 0) + 1;

    // Level: every 500 total score = 1 level (max 20)
    const oldLevel = this.data.playerLevel;
    this.data.playerLevel = Math.min(
      20,
      1 + Math.floor(this.data.totalScore / 500),
    );

    // Achievements
    const newAchievements: string[] = [];
    const check = (id: string, cond: boolean) => {
      if (cond && !this.data.achievements.includes(id)) {
        this.data.achievements.push(id);
        newAchievements.push(id);
      }
    };
    check('first_pop', this.data.totalExtractions >= 1);
    check('ten_pops', this.data.totalExtractions >= 10);
    check('fifty_pops', this.data.totalExtractions >= 50);
    check('century', this.data.totalExtractions >= 100);
    check('combo_x3', this.data.bestCombo >= 3);
    check('combo_x5', this.data.bestCombo >= 5);
    check('meter_club', this.data.totalLengthMm >= 1000);
    check('five_meters', this.data.totalLengthMm >= 5000);
    check('perfect_10', this.data.perfectExtractions >= 10);
    check('rich', this.data.coins >= 1000);
    check('high_roller', this.data.highScore >= 5000);
    check(
      'collector',
      Object.keys(this.data.pimpleCounts).length >= 5,
    );
    check('legend_hunter', (this.data.pimpleCounts['dilated-pore'] ?? 0) >= 1);
    check('survivor', this.data.totalDamageEvents === 0 && this.data.totalExtractions >= 20);

    this.save();
    return {
      leveledUp: this.data.playerLevel > oldLevel,
      newLevel: this.data.playerLevel,
      newAchievements,
    };
  }

  spendCoins(amount: number): boolean {
    if (this.data.coins < amount) return false;
    this.data.coins -= amount;
    this.save();
    return true;
  }

  buyTool(toolId: string, price: number): boolean {
    if (this.data.ownedTools.includes(toolId)) return false;
    if (!this.spendCoins(price)) return false;
    this.data.ownedTools.push(toolId);
    this.save();
    return true;
  }

  equipTool(toolId: string): void {
    if (this.data.ownedTools.includes(toolId)) {
      this.data.equippedTool = toolId;
      this.save();
    }
  }

  reset(): void {
    this.data = { ...DEFAULT_SAVE };
    this.save();
  }
}

export const ACHIEVEMENT_INFO: Record<string, { name: string; desc: string; icon: string }> = {
  first_pop: { name: 'First Pop!', desc: 'Ekstraksi pertama', icon: '🎉' },
  ten_pops: { name: 'Getting Started', desc: '10 ekstraksi', icon: '👍' },
  fifty_pops: { name: 'Addicted', desc: '50 ekstraksi', icon: '🔥' },
  century: { name: 'Century Club', desc: '100 ekstraksi', icon: '💯' },
  combo_x3: { name: 'On Fire', desc: 'Capai combo x3', icon: '⚡' },
  combo_x5: { name: 'Unstoppable', desc: 'Capai combo x5', icon: '🌟' },
  meter_club: { name: 'Meter Club', desc: 'Total 1 meter lemak', icon: '📏' },
  five_meters: { name: 'Sebum Farmer', desc: 'Total 5 meter lemak', icon: '🧬' },
  perfect_10: { name: 'Perfectionist', desc: '10 ekstraksi sempurna', icon: '💎' },
  rich: { name: 'Rich', desc: 'Kumpulkan 1000 koin', icon: '💰' },
  high_roller: { name: 'High Roller', desc: 'Score 5000 dalam 1 sesi', icon: '🎰' },
  collector: { name: 'Collector', desc: 'Temukan semua jenis jerawat', icon: '📖' },
  legend_hunter: { name: 'Legend Hunter', desc: 'Ekstrak Dilated Pore of Winer', icon: '🐉' },
  survivor: { name: 'Survivor', desc: '20 ekstraksi tanpa damage', icon: '🛡️' },
};
