import type { PimpleTypeConfig } from '../config/pimpleTypes';
import { SebumRope } from '../engine/Physics';

export type PimpleState =
  | 'idle' // waiting for player
  | 'pressing' // player is applying pressure
  | 'extruding' // sebum is flowing out
  | 'root-popping' // final root extraction moment
  | 'extracted' // done, success
  | 'ruptured' // done, sebum broke mid-way
  | 'damaged'; // done, skin damaged

export interface PimpleDamageEvent {
  amount: number;
  x: number;
  y: number;
  timestamp: number;
}

export class Pimple {
  config: PimpleTypeConfig;
  x: number;
  y: number;
  radius: number;
  state: PimpleState = 'idle';

  // Extraction progress
  pressure = 0;
  extractedMm = 0;
  totalMm: number;
  rope: SebumRope | null = null;

  // Skin condition
  redness: number;
  damage = 0;
  damageEvents: PimpleDamageEvent[] = [];
  swelling = 0;
  holeOpenness = 0;
  holeHealProgress = 0;

  // Timing
  pressStartTime = 0;
  stablePressTime = 0;
  lastPressureInSweetSpot = false;
  popped = false;
  rootIntact = false;

  // Visual seeds (deterministic per pimple)
  poreSeed: number;
  bumpOffsetX: number;
  bumpOffsetY: number;

  constructor(config: PimpleTypeConfig, x: number, y: number) {
    this.config = config;
    this.x = x;
    this.y = y;
    this.radius =
      config.radiusRange[0] +
      Math.random() * (config.radiusRange[1] - config.radiusRange[0]);
    this.totalMm =
      config.maxLengthMm * (0.6 + Math.random() * 0.4);
    this.redness = config.redness;
    this.poreSeed = Math.random() * 1000;
    this.bumpOffsetX = (Math.random() - 0.5) * 6;
    this.bumpOffsetY = (Math.random() - 0.5) * 6;
  }

  get progress(): number {
    return Math.min(1, this.extractedMm / this.totalMm);
  }

  get isActive(): boolean {
    return (
      this.state === 'pressing' ||
      this.state === 'extruding' ||
      this.state === 'root-popping'
    );
  }

  get isDone(): boolean {
    return (
      this.state === 'extracted' ||
      this.state === 'ruptured' ||
      this.state === 'damaged'
    );
  }

  get inSweetSpot(): boolean {
    const [lo, hi] = this.config.sweetSpot;
    return this.pressure >= lo && this.pressure <= hi;
  }

  get inDangerZone(): boolean {
    return this.pressure > 0.85;
  }

  /** Initialize the sebum rope when extraction starts. */
  startExtrusion(segmentLength: number): void {
    if (this.rope) return;
    const maxSegments = Math.ceil(this.totalMm * 2.2);
    this.rope = new SebumRope(this.x, this.y, segmentLength, maxSegments);
    this.state = 'extruding';
  }

  /** Register a damage event (over-squeeze). */
  addDamage(amount: number): void {
    this.damage = Math.min(1, this.damage + amount);
    this.redness = Math.min(1, this.redness + amount * 0.5);
    this.damageEvents.push({
      amount,
      x: this.x + (Math.random() - 0.5) * this.radius * 2,
      y: this.y + (Math.random() - 0.5) * this.radius * 2,
      timestamp: performance.now(),
    });
  }

  /** Mark extraction as complete. */
  complete(rootIntact: boolean): void {
    this.rootIntact = rootIntact;
    this.state = 'extracted';
    this.holeOpenness = 1;
  }

  /** Mark as ruptured (sebum broke mid-extraction). */
  rupture(): void {
    this.state = 'ruptured';
    this.rope?.break();
    this.holeOpenness = 0.6;
  }

  /** Mark as damaged (skin injury ended the session). */
  fail(): void {
    this.state = 'damaged';
    this.holeOpenness = 0.8;
  }

  /** Per-frame update for healing animations etc. */
  update(dt: number, canvasW: number, canvasH: number): void {
    if (this.rope && this.isActive) {
      this.rope.update(canvasW, canvasH);
    }
    if (this.isDone && this.holeOpenness > 0) {
      this.holeHealProgress = Math.min(1, this.holeHealProgress + dt * 0.15);
      this.holeOpenness = Math.max(0, 1 - this.holeHealProgress);
      this.redness = Math.max(
        this.config.redness * 0.3,
        this.redness - dt * 0.1,
      );
    }
    // Swelling decays
    this.swelling = Math.max(0, this.swelling - dt * 0.5);
  }
}
