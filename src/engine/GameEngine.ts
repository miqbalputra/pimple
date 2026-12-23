import { Renderer } from './Renderer';
import { InputHandler } from './InputHandler';
import { AudioEngine, haptic } from '../audio/AudioEngine';
import { Pimple } from '../game/Pimple';
import { ScoringSystem, type ScoreBreakdown } from '../game/ScoringSystem';
import { SaveManager } from '../game/SaveManager';
import { CloudScores } from '../game/CloudScores';
import { pickRandomPimpleType, getPimpleType } from '../config/pimpleTypes';
import { getTool } from '../config/tools';

export type GamePhase = 'menu' | 'playing' | 'result';

export interface GameCallbacks {
  onHudUpdate: (data: HudData) => void;
  onResult: (result: ScoreBreakdown, pimple: Pimple) => void;
  onPopup: (text: string, x: number, y: number, type: 'score' | 'damage' | 'bonus') => void;
  onPhaseChange: (phase: GamePhase) => void;
}

export interface HudData {
  score: number;
  combo: number;
  coins: number;
  pressure: number;
  sweetSpot: [number, number];
  lengthMm: number;
  maxLengthMm: number;
  pimpleName: string;
  pimpleRarity: string;
  hint: string;
  hintType: 'normal' | 'good' | 'danger';
}

const SEGMENT_LENGTH_MM = 1; // each rope segment = 1mm of sebum
const PIXELS_PER_MM = 7;

export class GameEngine {
  private renderer: Renderer;
  private input: InputHandler;
  private audio: AudioEngine;
  private scoring: ScoringSystem;
  readonly save: SaveManager;
  readonly cloud = new CloudScores();
  private callbacks: GameCallbacks;

  phase: GamePhase = 'menu';
  private pimple: Pimple | null = null;
  private sessionScore = 0;
  private lastTime = 0;
  private rafId = 0;

  // Pressure dynamics
  private damageCooldown = 0;
  private extrudeAccumulator = 0;
  private popPlayed = false;
  private rootPopPlayed = false;
  private resultDelayTimer = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks) {
    this.renderer = new Renderer(canvas);
    this.input = new InputHandler(canvas);
    this.audio = new AudioEngine();
    this.scoring = new ScoringSystem();
    this.save = new SaveManager();
    this.callbacks = callbacks;

    this.input.setCallbacks(
      () => this.handlePressStart(),
      () => this.handlePressEnd(),
    );

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  // ===== Public API =====

  startGame(): void {
    this.audio.unlock();
    this.phase = 'playing';
    this.sessionScore = 0;
    this.scoring.reset();
    this.renderer.clearBloodSpots();
    this.spawnPimple();
    this.callbacks.onPhaseChange('playing');
  }

  nextPimple(): void {
    this.renderer.clearBloodSpots();
    this.scoring.reset();
    this.spawnPimple();
    this.phase = 'playing';
    this.callbacks.onPhaseChange('playing');
  }

  goToMenu(): void {
    this.phase = 'menu';
    this.pimple = null;
    this.audio.stopSquelch();
    this.input.reset();
    this.callbacks.onPhaseChange('menu');
  }

  playUiClick(): void {
    this.audio.unlock();
    this.audio.playClick();
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.audio.stopSquelch();
  }

  // ===== Internal =====

  private spawnPimple(): void {
    const { playerLevel, ownedTools } = this.save.snapshot;
    const luckBonus = ownedTools.includes('pro-extractor') ? 0.5 : 0;
    const config = pickRandomPimpleType(playerLevel, luckBonus);

    // Spawn position: center-ish with some variance
    const cx = this.renderer.centerX;
    const cy = this.renderer.centerY;
    const offsetRange = Math.min(cx, cy) * 0.25;
    const x = cx + (Math.random() - 0.5) * offsetRange * 2;
    const y = cy + (Math.random() - 0.5) * offsetRange * 2;

    this.pimple = new Pimple(config, x, y);
    this.damageCooldown = 0;
    this.extrudeAccumulator = 0;
    this.popPlayed = false;
    this.rootPopPlayed = false;
    this.resultDelayTimer = 0;
    this.input.reset();
  }

  private get effectiveSweetSpot(): [number, number] {
    if (!this.pimple) return [0.35, 0.65];
    const tool = getTool(this.save.snapshot.equippedTool);
    const [lo, hi] = this.pimple.config.sweetSpot;
    const center = (lo + hi) / 2;
    const halfWidth = ((hi - lo) / 2) * (1 + tool.sweetSpotBonus);
    return [
      Math.max(0.05, center - halfWidth),
      Math.min(0.95, center + halfWidth),
    ];
  }

  private handlePressStart(): void {
    this.audio.unlock();
    if (this.phase !== 'playing' || !this.pimple || this.pimple.isDone) return;
    const p = this.pimple;
    if (p.state === 'idle') {
      p.state = 'pressing';
      p.pressStartTime = performance.now();
    }
  }

  private handlePressEnd(): void {
    if (this.phase !== 'playing' || !this.pimple) return;
    const p = this.pimple;
    if (p.state === 'extruding' || p.state === 'pressing') {
      if (p.state === 'extruding' && p.progress >= 0.95) {
        // Almost done — releasing now still counts as completion
        this.completeExtraction();
      } else if (p.extractedMm > 1 && p.progress < 0.95) {
        // Released early — sebum breaks if partially extracted
        p.rupture();
        this.audio.stopSquelch();
        this.audio.playBreak();
        this.scoring.breakCombo();
        haptic([80, 40, 80]);
        this.callbacks.onPopup(
          'PUTUS!',
          p.x,
          p.y - p.radius - 20,
          'damage',
        );
        this.resultDelayTimer = 1.2;
      } else if (p.state === 'pressing') {
        p.state = 'idle';
        p.pressure = 0;
      }
    }
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (this.phase === 'playing' && this.pimple) {
      this.updatePlaying(dt);
    } else if (this.pimple) {
      this.pimple.update(dt, this.renderer.centerX * 2, this.renderer.centerY * 2);
    }

    // Hand animation follows the input; visible only while actively pressing
    const inputState = this.input.state;
    const toolId = this.save.snapshot.equippedTool;
    const handActive =
      inputState.isPressing &&
      this.phase === 'playing' &&
      !!this.pimple &&
      !this.pimple.isDone;
    this.renderer.hand.update(
      dt,
      inputState.x,
      inputState.y,
      handActive,
      this.pimple?.state === 'extruding',
    );

    // Render
    this.renderer.render(
      this.pimple,
      dt,
      inputState.isPressing && this.phase === 'playing',
      inputState.x,
      inputState.y,
      this.pimple?.pressure ?? 0,
      toolId,
    );

    if (this.phase === 'playing' && this.pimple) {
      this.emitHud();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updatePlaying = (dt: number): void => {
    const p = this.pimple!;
    const input = this.input.state;
    const tool = getTool(this.save.snapshot.equippedTool);
    const [swLo, swHi] = this.effectiveSweetSpot;

    p.update(dt, this.renderer.centerX * 2, this.renderer.centerY * 2);

    // Result delay after rupture/damage
    if (this.resultDelayTimer > 0) {
      this.resultDelayTimer -= dt;
      if (this.resultDelayTimer <= 0 && p.isDone) {
        this.finishExtraction();
      }
      return;
    }

    if (p.isDone) return;

    // ===== Pressure dynamics =====
    // Model: mouse/touch distance from pimple center directly controls
    // target pressure. Closer = harder. A slow sinusoidal drift forces
    // the player to actively correct, scaled by pimple resistance.
    if (input.isPressing) {
      const dx = input.x - p.x;
      const dy = input.y - p.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const maxDist = p.radius * 3;
      const proximity = Math.max(0, 1 - dist / maxDist);

      let pinchBonus = 0;
      if (input.isPinching) {
        pinchBonus = Math.max(0, 1 - input.pinchDistance / 200) * 0.3;
      }

      // Slow drift — harder pimples drift more, tools with better
      // pressureControl reduce it.
      const driftAmp = 0.07 * p.config.pressureResistance * (1 / tool.pressureControl);
      const drift =
        Math.sin(performance.now() * 0.0009 * (0.6 + p.config.pressureResistance)) *
        driftAmp;

      const targetPressure = Math.min(
        1,
        Math.max(0, 0.08 + proximity * 0.87 + pinchBonus + drift),
      );

      // Pressure follows target with asymmetric ramp (rises slower than falls)
      const rampUp = 1.4 * tool.pressureControl;
      const rampDown = 2.8;
      if (targetPressure > p.pressure) {
        p.pressure = Math.min(targetPressure, p.pressure + rampUp * dt);
      } else {
        p.pressure = Math.max(targetPressure, p.pressure - rampDown * dt);
      }

      if (p.pressure > 0.7 && Math.random() < dt * 5) {
        haptic(15);
      }
    } else {
      p.pressure = Math.max(0, p.pressure - dt * 2);
      if (p.state === 'extruding' && p.pressure < 0.1) {
        this.handlePressEnd();
      }
    }

    const inSweet = p.pressure >= swLo && p.pressure <= swHi;
    const inDanger = p.pressure > 0.85;

    // ===== State transitions =====
    if (p.state === 'pressing' || p.state === 'idle') {
      if (input.isPressing && p.pressure >= swLo) {
        // Pop! Initial breakthrough
        if (!this.popPlayed) {
          this.popPlayed = true;
          this.renderer.hand.triggerPoke();
          this.audio.playPop(
            p.config.popFrequency,
            p.config.popDuration,
            0.5 + p.pressure * 0.5,
          );
          haptic(40);
          p.swelling = 0.5;
        }
        if (p.pressure >= swLo && p.pressure <= swHi) {
          p.startExtrusion(SEGMENT_LENGTH_MM * PIXELS_PER_MM);
          this.audio.startSquelch(p.config.squelchTone);
        }
      }
    }

    // ===== Extrusion =====
    if (p.state === 'extruding' && p.rope) {
      if (inSweet && input.isPressing) {
        p.stablePressTime += dt;
        p.lastPressureInSweetSpot = true;

        // Grow sebum rope
        this.extrudeAccumulator += dt * p.config.extrudeSpeed * tool.extrudeSpeedMult;
        const segmentTime = 0.08; // seconds per segment at speed 1
        while (this.extrudeAccumulator >= segmentTime) {
          this.extrudeAccumulator -= segmentTime;
          const grew = p.rope.grow(0.15, 1, 0.35);
          if (grew) {
            p.extractedMm = Math.min(
              p.totalMm,
              p.extractedMm + SEGMENT_LENGTH_MM,
            );
          }
        }

        this.audio.setSquelchIntensity(p.config.extrudeSpeed * tool.extrudeSpeedMult);
        this.scoring.update(dt, true, true);

        // Check completion
        if (p.extractedMm >= p.totalMm) {
          this.completeExtraction();
        }
      } else if (input.isPressing && !inSweet) {
        p.lastPressureInSweetSpot = false;
        this.scoring.update(dt, false, true);

        // Too much pressure = damage
        if (inDanger) {
          this.damageCooldown -= dt;
          if (this.damageCooldown <= 0) {
            this.damageCooldown = 0.4;
            const dmgAmount =
              0.08 * (1 - tool.damageResist) * (p.pressure - 0.85) * 4;
            p.addDamage(dmgAmount);
            this.audio.playDamage();
            this.renderer.addBloodSpot(
              p.x + (Math.random() - 0.5) * p.radius * 2,
              p.y + (Math.random() - 0.5) * p.radius * 2,
            );
            haptic([60, 30, 60]);
            this.callbacks.onPopup(
              'KULIT RUSAK!',
              p.x + (Math.random() - 0.5) * 60,
              p.y - p.radius - 10,
              'damage',
            );
            this.scoring.breakCombo();

            // Severe damage ends extraction
            if (p.damage >= 1) {
              p.fail();
              this.audio.stopSquelch();
              this.resultDelayTimer = 1.5;
            }
          }
        } else if (p.pressure > swHi) {
          // Above sweet spot but not danger — extrusion stalls
          this.audio.setSquelchIntensity(0.2);
        } else {
          // Below sweet spot — extrusion slows
          this.audio.setSquelchIntensity(0.3);
        }
      } else if (!input.isPressing) {
        this.scoring.update(dt, false, false);
      }

      // Random micro-break chance if pressure unstable
      if (
        input.isPressing &&
        !inSweet &&
        p.pressure > swHi &&
        Math.random() < dt * p.config.viscosity * 0.5
      ) {
        p.rupture();
        this.audio.stopSquelch();
        this.audio.playBreak();
        this.scoring.breakCombo();
        haptic([80, 40, 80]);
        this.callbacks.onPopup('PUTUS!', p.x, p.y - p.radius - 20, 'damage');
        this.resultDelayTimer = 1.2;
      }
    }
  };

  private completeExtraction(): void {
    const p = this.pimple!;
    p.state = 'root-popping';

    // Root pop moment
    if (!this.rootPopPlayed) {
      this.rootPopPlayed = true;
      this.renderer.hand.triggerPoke();
      const intact = Math.random() < p.config.rootIntactChance;
      p.rootIntact = intact;
      this.audio.stopSquelch();
      this.audio.playPop(
        p.config.popFrequency * 0.7,
        p.config.popDuration * 2,
        1,
      );
      haptic([50, 30, 100]);

      if (intact) {
        this.callbacks.onPopup(
          'ROOT UTUH! +50%',
          p.x,
          p.y - p.radius - 30,
          'bonus',
        );
      }

      p.complete(intact);
      this.resultDelayTimer = 1.4;
    }
  }

  private finishExtraction(): void {
    const p = this.pimple!;
    const breakdown = this.scoring.calculateFinal(p);
    this.sessionScore += breakdown.totalScore;

    // Save result
    const { newAchievements, leveledUp, newLevel } = this.save.addExtractionResult({
      score: breakdown.totalScore,
      lengthMm: breakdown.lengthMm,
      coins: breakdown.coinsEarned,
      pimpleId: p.config.id,
      combo: breakdown.comboMultiplier,
      damageEvents: p.damageEvents.length,
      perfect: breakdown.rating === 'S',
    });

    if (breakdown.totalScore > 0) {
      void this.cloud.submitScore({
        score: breakdown.totalScore,
        lengthMm: breakdown.lengthMm,
        pimpleType: p.config.id,
        combo: breakdown.comboMultiplier,
        rating: breakdown.rating,
      });
      this.audio.playSuccess(breakdown.rating);
    }
    if (breakdown.coinsEarned > 0) {
      setTimeout(() => this.audio.playCoin(), 400);
    }

    // Achievement popups
    newAchievements.forEach((_id, i) => {
      setTimeout(() => {
        this.callbacks.onPopup(
          `🏆 Achievement!`,
          this.renderer.centerX,
          this.renderer.centerY - 100 - i * 40,
          'bonus',
        );
      }, 600 + i * 500);
    });

    if (leveledUp) {
      setTimeout(() => {
        this.callbacks.onPopup(
          `LEVEL UP! Lv.${newLevel}`,
          this.renderer.centerX,
          this.renderer.centerY - 60,
          'bonus',
        );
      }, 800);
    }

    this.phase = 'result';
    this.callbacks.onResult(breakdown, p);
    this.callbacks.onPhaseChange('result');
  }

  private emitHud(): void {
    const p = this.pimple!;
    const [swLo, swHi] = this.effectiveSweetSpot;
    const input = this.input.state;

    let hint = 'Tekan & tahan di jerawat';
    let hintType: 'normal' | 'good' | 'danger' = 'normal';

    if (p.isDone) {
      hint = 'Selesai!';
    } else if (input.isPressing) {
      if (p.pressure > 0.85) {
        hint = 'TERLALU KERAS! Kurangi tekanan!';
        hintType = 'danger';
      } else if (p.pressure >= swLo && p.pressure <= swHi) {
        hint = p.state === 'extruding' ? 'Sempurna! Terus tahan...' : 'Zona optimal!';
        hintType = 'good';
      } else if (p.pressure > swHi) {
        hint = 'Terlalu keras, sedikit kurangi';
      } else {
        hint = 'Tekan lebih dalam...';
      }
    }

    this.callbacks.onHudUpdate({
      score: this.sessionScore,
      combo: this.scoring.currentCombo,
      coins: this.save.snapshot.coins,
      pressure: p.pressure,
      sweetSpot: [swLo, swHi],
      lengthMm: p.extractedMm,
      maxLengthMm: p.totalMm,
      pimpleName: p.config.name,
      pimpleRarity: p.config.rarity,
      hint,
      hintType,
    });
  }

  /** Get a specific pimple type for debug/testing. */
  spawnSpecificPimple(typeId: string): void {
    const config = getPimpleType(typeId);
    this.pimple = new Pimple(
      config,
      this.renderer.centerX,
      this.renderer.centerY,
    );
    this.damageCooldown = 0;
    this.popPlayed = false;
    this.rootPopPlayed = false;
    this.resultDelayTimer = 0;
  }
}
