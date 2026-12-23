import type { Pimple } from './Pimple';

export interface ScoreBreakdown {
  baseScore: number;
  lengthMm: number;
  comboMultiplier: number;
  comboBonus: number;
  intactBonus: number;
  damagePenalty: number;
  totalScore: number;
  coinsEarned: number;
  rating: string;
  ratingStars: number;
}

export class ScoringSystem {
  private comboMultiplier = 1;
  private stableTime = 0;
  private maxCombo = 1;

  get currentCombo(): number {
    return this.comboMultiplier;
  }

  get currentMaxCombo(): number {
    return this.maxCombo;
  }

  reset(): void {
    this.comboMultiplier = 1;
    this.stableTime = 0;
    this.maxCombo = 1;
  }

  /**
   * Update combo based on whether pressure is in the sweet spot.
   * Called every frame while extruding.
   */
  update(dt: number, inSweetSpot: boolean, isExtruding: boolean): void {
    if (isExtruding && inSweetSpot) {
      this.stableTime += dt;
      // Combo grows: +0.1x per second of stable pressure, capped at 5x
      this.comboMultiplier = Math.min(5, 1 + this.stableTime * 0.35);
      this.maxCombo = Math.max(this.maxCombo, this.comboMultiplier);
    } else if (isExtruding && !inSweetSpot) {
      // Decay combo when outside sweet spot
      this.stableTime = Math.max(0, this.stableTime - dt * 2);
      this.comboMultiplier = Math.max(1, 1 + this.stableTime * 0.35);
    }
  }

  /** Break combo (e.g. when pressure released early). */
  breakCombo(): void {
    this.comboMultiplier = 1;
    this.stableTime = 0;
  }

  calculateFinal(pimple: Pimple): ScoreBreakdown {
    const cfg = pimple.config;
    const lengthMm = pimple.extractedMm;
    const baseScore = Math.round(lengthMm * cfg.basePointPerMm);
    const comboBonus = Math.round(baseScore * (this.maxCombo - 1));
    const intactBonus =
      pimple.rootIntact && pimple.state === 'extracted'
        ? Math.round((baseScore + comboBonus) * 0.5)
        : 0;
    const damagePenalty = Math.round(
      pimple.damage * 200 + pimple.damageEvents.length * 50,
    );
    let totalScore = baseScore + comboBonus + intactBonus - damagePenalty;

    // Ruptured = half points
    if (pimple.state === 'ruptured') {
      totalScore = Math.round(totalScore * 0.5);
    }
    // Damaged = heavy penalty
    if (pimple.state === 'damaged') {
      totalScore = Math.round(totalScore * 0.25);
    }
    totalScore = Math.max(0, totalScore);

    const coinsEarned = Math.max(1, Math.round(totalScore / 10));

    // Rating
    let rating = 'C';
    let ratingStars = 1;
    const ratio = pimple.progress;
    if (pimple.state === 'damaged') {
      rating = 'D';
      ratingStars = 0;
    } else if (pimple.state === 'ruptured') {
      rating = 'C';
      ratingStars = 1;
    } else if (ratio >= 0.95 && pimple.rootIntact && pimple.damage < 0.1) {
      rating = 'S';
      ratingStars = 5;
    } else if (ratio >= 0.85 && pimple.damage < 0.2) {
      rating = 'A';
      ratingStars = 4;
    } else if (ratio >= 0.6) {
      rating = 'B';
      ratingStars = 3;
    } else {
      rating = 'C';
      ratingStars = 2;
    }

    return {
      baseScore,
      lengthMm,
      comboMultiplier: this.maxCombo,
      comboBonus,
      intactBonus,
      damagePenalty,
      totalScore,
      coinsEarned,
      rating,
      ratingStars,
    };
  }
}
