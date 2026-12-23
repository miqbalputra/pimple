/**
 * Procedural hand + extraction tool renderer with animation.
 *
 * Animation phases:
 *  - entering:  hand slides in from bottom-right; tool "grab" flourish
 *               (tool spins/scales into the grip)
 *  - active:    tool tip follows the input point with smoothing, plus
 *               subtle tremor/bob for a live, human feel
 *  - poke:      quick thrust along the tool axis (stabbing the pimple)
 *  - squeeze:   rhythmic open/close of tweezers/fingers while extruding
 *  - retracting: hand pulls back off-screen when released/done
 *
 * Everything is drawn with Canvas 2D gradients — no image assets.
 * Local coordinate space: tool tip at (0,0), wrist along +X, rotated by
 * HAND_ANGLE so the hand comes from the upper-right of the tip.
 */

export type HandPhase = 'hidden' | 'entering' | 'active' | 'retracting';

export interface HandState {
  phase: HandPhase;
  x: number;
  y: number;
  startX: number;
  startY: number;
  enterProgress: number;
  retractProgress: number;
  retractFromX: number;
  retractFromY: number;
  pokeT: number;
  squeezePhase: number;
  time: number;
  extruding: boolean;
  visible: boolean;
}

const HAND_ANGLE = -0.55;
const ENTER_DURATION = 0.45;
const RETRACT_DURATION = 0.32;
const POKE_DURATION = 0.28;

const SKIN = {
  base: '#e6b088',
  light: '#f6d7b8',
  mid: '#dfa47a',
  shadow: '#c78a5f',
  deepShadow: '#a96f48',
  nail: '#f4dcc8',
  nailEdge: 'rgba(176, 120, 88, 0.45)',
  line: 'rgba(150, 90, 55, 0.35)',
};

const METAL = {
  dark: '#7d8790',
  mid: '#b9c2ca',
  light: '#eef2f5',
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

export class HandRenderer {
  private viewportW = 0;
  private viewportH = 0;

  state: HandState = {
    phase: 'hidden',
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    enterProgress: 0,
    retractProgress: 0,
    retractFromX: 0,
    retractFromY: 0,
    pokeT: -1,
    squeezePhase: 0,
    time: 0,
    extruding: false,
    visible: false,
  };

  setViewport(w: number, h: number): void {
    this.viewportW = w;
    this.viewportH = h;
  }

  triggerPoke(): void {
    this.state.pokeT = 0;
  }

  update(
    dt: number,
    targetX: number,
    targetY: number,
    active: boolean,
    extruding: boolean,
  ): void {
    const s = this.state;
    s.time += dt;
    s.extruding = extruding;

    if (s.pokeT >= 0) {
      s.pokeT += dt / POKE_DURATION;
      if (s.pokeT >= 1) s.pokeT = -1;
    }
    if (extruding) {
      s.squeezePhase += dt;
    }

    switch (s.phase) {
      case 'hidden': {
        if (active) {
          s.phase = 'entering';
          s.enterProgress = 0;
          s.startX = this.viewportW + 180;
          s.startY = this.viewportH + 180;
          s.x = s.startX;
          s.y = s.startY;
        }
        break;
      }
      case 'entering': {
        s.enterProgress += dt / ENTER_DURATION;
        const t = easeOutCubic(clamp(s.enterProgress, 0, 1));
        s.x = lerp(s.startX, targetX, t);
        s.y = lerp(s.startY, targetY, t);
        if (s.enterProgress >= 1) {
          s.phase = 'active';
        }
        if (!active) {
          s.phase = 'retracting';
          s.retractProgress = 0;
          s.retractFromX = s.x;
          s.retractFromY = s.y;
        }
        break;
      }
      case 'active': {
        const k = 1 - Math.exp(-dt * 14);
        s.x += (targetX - s.x) * k;
        s.y += (targetY - s.y) * k;
        if (!active) {
          s.phase = 'retracting';
          s.retractProgress = 0;
          s.retractFromX = s.x;
          s.retractFromY = s.y;
        }
        break;
      }
      case 'retracting': {
        if (active) {
          s.phase = 'active';
          break;
        }
        s.retractProgress += dt / RETRACT_DURATION;
        const t = easeInCubic(clamp(s.retractProgress, 0, 1));
        s.x = lerp(s.retractFromX, this.viewportW + 180, t);
        s.y = lerp(s.retractFromY, this.viewportH + 180, t);
        if (s.retractProgress >= 1) {
          s.phase = 'hidden';
        }
        break;
      }
    }

    s.visible = s.phase !== 'hidden';
  }

  // ===== Rendering =====

  render(ctx: CanvasRenderingContext2D, toolId: string): void {
    const s = this.state;
    if (!s.visible) return;

    const squeeze = s.extruding
      ? (Math.sin(s.squeezePhase * Math.PI * 2 * 3) + 1) / 2
      : 0;
    const thrust = s.pokeT >= 0 ? Math.sin(s.pokeT * Math.PI) * 16 : 0;
    const grabG =
      s.phase === 'entering' ? clamp((s.enterProgress - 0.25) / 0.35, 0, 1) : 1;
    const bob = Math.sin(s.time * 2.2) * 2.2;

    // Live tremor so the hand never feels robotic
    const tx = s.x + Math.sin(s.time * 13.1) * 1.6 + Math.sin(s.time * 7.7) * 1.1;
    const ty = s.y + Math.cos(s.time * 11.3) * 1.5;

    // Soft shadow cast on the skin
    ctx.save();
    ctx.translate(tx + 16, ty + 20);
    ctx.rotate(HAND_ANGLE);
    const shadowG = ctx.createRadialGradient(150, 0, 20, 150, 0, 190);
    shadowG.addColorStop(0, 'rgba(60, 25, 10, 0.20)');
    shadowG.addColorStop(1, 'rgba(60, 25, 10, 0)');
    ctx.fillStyle = shadowG;
    ctx.beginPath();
    ctx.ellipse(150, 0, 190, 60, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(
      HAND_ANGLE +
        Math.sin(s.time * 1.7) * 0.02 +
        (s.pokeT >= 0 ? Math.sin(s.pokeT * Math.PI) * 0.06 : 0),
    );
    ctx.translate(-thrust, bob);

    if (toolId === 'fingers') {
      this.drawPinchPose(ctx, squeeze);
    } else {
      this.drawForearm(ctx);
      this.drawTool(ctx, toolId, squeeze, grabG);
      this.drawPalm(ctx);
      this.drawCurledFingers(ctx, squeeze);
      this.drawThumb(ctx, squeeze);
    }

    ctx.restore();
  }

  // ===== Body parts =====

  private drawForearm(ctx: CanvasRenderingContext2D): void {
    // Forearm: tapered rounded shape from wrist toward bottom-right
    const g = ctx.createLinearGradient(160, -60, 160, 60);
    g.addColorStop(0, SKIN.light);
    g.addColorStop(0.45, SKIN.base);
    g.addColorStop(1, SKIN.shadow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(150, -52);
    ctx.quadraticCurveTo(300, -62, 480, -70);
    ctx.lineTo(480, 70);
    ctx.quadraticCurveTo(300, 62, 150, 52);
    ctx.closePath();
    ctx.fill();

    // Sleeve
    const sleeveG = ctx.createLinearGradient(330, -70, 330, 70);
    sleeveG.addColorStop(0, '#3d4c63');
    sleeveG.addColorStop(1, '#26313f');
    ctx.fillStyle = sleeveG;
    ctx.beginPath();
    ctx.moveTo(335, -64);
    ctx.lineTo(480, -70);
    ctx.lineTo(480, 70);
    ctx.lineTo(335, 64);
    ctx.closePath();
    ctx.fill();
    // Sleeve cuff highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(335, -64);
    ctx.lineTo(335, 64);
    ctx.stroke();
  }

  private drawPalm(ctx: CanvasRenderingContext2D): void {
    // Back of hand
    const g = ctx.createRadialGradient(140, -30, 10, 175, 0, 110);
    g.addColorStop(0, SKIN.light);
    g.addColorStop(0.5, SKIN.base);
    g.addColorStop(1, SKIN.shadow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(175, 0, 88, 64, 0, 0, Math.PI * 2);
    ctx.fill();

    // Knuckle highlights
    ctx.fillStyle = 'rgba(255, 235, 210, 0.25)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(128, -36 + i * 24, 12, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Tendon lines
    ctx.strokeStyle = SKIN.line;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(200, -26 + i * 24);
      ctx.quadraticCurveTo(160, -30 + i * 24, 132, -32 + i * 24);
      ctx.stroke();
    }
  }

  private drawCurledFingers(ctx: CanvasRenderingContext2D, squeeze: number): void {
    // Four fingers curled over the tool grip
    const press = squeeze * 4;
    for (let i = 0; i < 4; i++) {
      const y = -36 + i * 24;
      const len = i === 0 ? 1 : i === 3 ? 0.82 : 0.94;
      const tipX = 108 + (1 - len) * 40 + press;
      const tipY = y * 0.55;

      // Finger shadow
      ctx.strokeStyle = 'rgba(120, 70, 40, 0.25)';
      ctx.lineWidth = 25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(158, y * 1.15 + 3);
      ctx.quadraticCurveTo(128, y * 0.9 + 3, tipX + 3, tipY + 3);
      ctx.stroke();

      // Finger body
      const g = ctx.createLinearGradient(150, y - 14, 150, y + 14);
      g.addColorStop(0, SKIN.light);
      g.addColorStop(0.5, SKIN.base);
      g.addColorStop(1, SKIN.mid);
      ctx.strokeStyle = g;
      ctx.lineWidth = 23;
      ctx.beginPath();
      ctx.moveTo(158, y * 1.15);
      ctx.quadraticCurveTo(128, y * 0.9, tipX, tipY);
      ctx.stroke();

      // Knuckle crease
      ctx.strokeStyle = SKIN.line;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(140, y * 0.95 - 8);
      ctx.quadraticCurveTo(136, y * 0.95, 140, y * 0.95 + 8);
      ctx.stroke();

      // Fingernail (visible on curled fingers, back-of-hand view)
      ctx.save();
      ctx.translate(tipX + 4, tipY - 7);
      ctx.rotate(-0.5);
      ctx.fillStyle = SKIN.nail;
      ctx.strokeStyle = SKIN.nailEdge;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.ellipse(-2, -1.5, 3, 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawThumb(ctx: CanvasRenderingContext2D, squeeze: number): void {
    const press = squeeze * 5;
    const tipX = 116 + press;
    const tipY = 22 - press * 0.4;

    // Thumb shadow
    ctx.strokeStyle = 'rgba(120, 70, 40, 0.25)';
    ctx.lineWidth = 29;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(196, 46 + 3);
    ctx.quadraticCurveTo(150, 44 + 3, tipX + 3, tipY + 3);
    ctx.stroke();

    // Thumb body
    const g = ctx.createLinearGradient(180, 20, 180, 60);
    g.addColorStop(0, SKIN.light);
    g.addColorStop(0.5, SKIN.base);
    g.addColorStop(1, SKIN.shadow);
    ctx.strokeStyle = g;
    ctx.lineWidth = 27;
    ctx.beginPath();
    ctx.moveTo(196, 46);
    ctx.quadraticCurveTo(150, 44, tipX, tipY);
    ctx.stroke();

    // Thumbnail
    ctx.save();
    ctx.translate(tipX + 2, tipY - 8);
    ctx.rotate(-0.35);
    ctx.fillStyle = SKIN.nail;
    ctx.strokeStyle = SKIN.nailEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.beginPath();
    ctx.ellipse(-2.5, -2, 3.5, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Two-finger pinch pose used when the equipped tool is bare fingers. */
  private drawPinchPose(ctx: CanvasRenderingContext2D, squeeze: number): void {
    const gap = lerp(16, 4, squeeze);

    // Partial back of hand
    const g = ctx.createRadialGradient(200, -20, 10, 220, 0, 120);
    g.addColorStop(0, SKIN.light);
    g.addColorStop(0.5, SKIN.base);
    g.addColorStop(1, SKIN.shadow);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(225, 0, 80, 85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Index finger (upper)
    this.drawPinchFinger(ctx, 185, -78, 66, -34, 8, -gap / 2, 25);
    // Thumb (lower)
    this.drawPinchFinger(ctx, 195, 66, 74, 30, 6, gap / 2, 28);
  }

  private drawPinchFinger(
    ctx: CanvasRenderingContext2D,
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    width: number,
  ): void {
    ctx.lineCap = 'round';
    // Shadow
    ctx.strokeStyle = 'rgba(120, 70, 40, 0.25)';
    ctx.lineWidth = width + 2;
    ctx.beginPath();
    ctx.moveTo(x0 + 3, y0 + 3);
    ctx.quadraticCurveTo(cx + 3, cy + 3, x1 + 3, y1 + 3);
    ctx.stroke();
    // Body
    const g = ctx.createLinearGradient(x0, y0 - 20, x0, y0 + 20);
    g.addColorStop(0, SKIN.light);
    g.addColorStop(0.5, SKIN.base);
    g.addColorStop(1, SKIN.mid);
    ctx.strokeStyle = g;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    // Nail at tip
    ctx.save();
    ctx.translate(x1 + 3, y1 - 6);
    ctx.fillStyle = SKIN.nail;
    ctx.strokeStyle = SKIN.nailEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // ===== Tools =====

  private drawTool(
    ctx: CanvasRenderingContext2D,
    toolId: string,
    squeeze: number,
    grabG: number,
  ): void {
    if (grabG <= 0) return;
    ctx.save();
    // Grab flourish: tool spins/scales into the grip while entering
    ctx.translate(150, 0);
    ctx.rotate((1 - grabG) * -1.0);
    ctx.scale(0.7 + 0.3 * grabG, 0.7 + 0.3 * grabG);
    ctx.globalAlpha = grabG;
    ctx.translate(-150, 0);

    switch (toolId) {
      case 'tweezers':
        this.drawTweezers(ctx, squeeze);
        break;
      case 'sterile-needle':
        this.drawNeedle(ctx);
        break;
      case 'loop-extractor':
        this.drawLoop(ctx, squeeze);
        break;
      case 'pro-extractor':
        this.drawProExtractor(ctx, squeeze);
        break;
      default:
        this.drawTweezers(ctx, squeeze);
    }

    ctx.restore();
  }

  private metalStroke(ctx: CanvasRenderingContext2D, width: number): void {
    const g = ctx.createLinearGradient(0, -width, 0, width);
    g.addColorStop(0, METAL.light);
    g.addColorStop(0.5, METAL.mid);
    g.addColorStop(1, METAL.dark);
    ctx.strokeStyle = g;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
  }

  private drawTweezers(ctx: CanvasRenderingContext2D, squeeze: number): void {
    const gap = lerp(9, 2, squeeze);

    // Spring joint at the back
    this.metalStroke(ctx, 6);
    ctx.beginPath();
    ctx.moveTo(168, -7);
    ctx.quadraticCurveTo(182, 0, 168, 7);
    ctx.stroke();

    // Two arms tapering to the tips
    for (const side of [-1, 1]) {
      const g = ctx.createLinearGradient(0, side * 10 - 4, 0, side * 10 + 4);
      g.addColorStop(0, METAL.light);
      g.addColorStop(0.5, METAL.mid);
      g.addColorStop(1, METAL.dark);
      ctx.strokeStyle = g;
      ctx.lineCap = 'round';
      // Upper arm (thick)
      ctx.lineWidth = 5.5;
      ctx.beginPath();
      ctx.moveTo(166, side * 6);
      ctx.quadraticCurveTo(90, side * 8, 26, side * (gap / 2 + 2));
      ctx.stroke();
      // Fine tip
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(26, side * (gap / 2 + 2));
      ctx.lineTo(0, side * (gap / 2));
      ctx.stroke();
      // Specular line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(160, side * 6 - 1.5);
      ctx.quadraticCurveTo(90, side * 8 - 1.5, 26, side * (gap / 2 + 2) - 1);
      ctx.stroke();
    }

    // Grip texture where fingers hold
    ctx.strokeStyle = 'rgba(60, 70, 80, 0.5)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(120 + i * 10, -9);
      ctx.lineTo(120 + i * 10, 9);
      ctx.stroke();
    }
  }

  private drawNeedle(ctx: CanvasRenderingContext2D): void {
    // Plastic handle
    const g = ctx.createLinearGradient(0, -14, 0, 14);
    g.addColorStop(0, '#e86a6a');
    g.addColorStop(0.5, '#c94545');
    g.addColorStop(1, '#9c3030');
    ctx.fillStyle = g;
    this.roundRect(ctx, 62, -13, 112, 26, 8);
    ctx.fill();
    // Handle grip rings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(80 + i * 16, -12);
      ctx.lineTo(80 + i * 16, 12);
      ctx.stroke();
    }
    // Metal hub
    this.metalStroke(ctx, 8);
    ctx.beginPath();
    ctx.moveTo(66, 0);
    ctx.lineTo(52, 0);
    ctx.stroke();
    // Shaft
    this.metalStroke(ctx, 3);
    ctx.beginPath();
    ctx.moveTo(52, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    // Sharp bevel tip
    ctx.fillStyle = METAL.light;
    ctx.beginPath();
    ctx.moveTo(10, -1.6);
    ctx.lineTo(0, 0);
    ctx.lineTo(10, 1.6);
    ctx.closePath();
    ctx.fill();
  }

  private drawLoop(ctx: CanvasRenderingContext2D, squeeze: number): void {
    // Handle
    const g = ctx.createLinearGradient(0, -11, 0, 11);
    g.addColorStop(0, METAL.light);
    g.addColorStop(0.5, METAL.mid);
    g.addColorStop(1, METAL.dark);
    ctx.fillStyle = g;
    this.roundRect(ctx, 66, -10, 108, 20, 6);
    ctx.fill();
    // Shaft
    this.metalStroke(ctx, 5);
    ctx.beginPath();
    ctx.moveTo(70, 0);
    ctx.lineTo(24, 0);
    ctx.stroke();
    // Loop — presses around the pimple while squeezing
    const ry = 19 - squeeze * 7;
    ctx.strokeStyle = METAL.mid;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(4, 0, 15, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(4, -1.5, 15, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }

  private drawProExtractor(ctx: CanvasRenderingContext2D, squeeze: number): void {
    const s = this.state;
    // Pen body
    const g = ctx.createLinearGradient(0, -16, 0, 16);
    g.addColorStop(0, '#3a4048');
    g.addColorStop(0.5, '#23272e');
    g.addColorStop(1, '#14171c');
    ctx.fillStyle = g;
    this.roundRect(ctx, 48, -15, 126, 30, 9);
    ctx.fill();
    // Gold accent stripe
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(60, -15, 6, 30);
    ctx.fillRect(150, -15, 4, 30);
    // LED indicator (blinks)
    const blink = 0.5 + Math.sin(s.time * 6) * 0.5;
    ctx.fillStyle = `rgba(74, 222, 128, ${0.4 + blink * 0.6})`;
    ctx.beginPath();
    ctx.arc(140, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Metal cone tip
    const coneG = ctx.createLinearGradient(0, -8, 0, 8);
    coneG.addColorStop(0, METAL.light);
    coneG.addColorStop(1, METAL.dark);
    ctx.fillStyle = coneG;
    ctx.beginPath();
    ctx.moveTo(48, -8);
    ctx.lineTo(12, -2.5);
    ctx.lineTo(12, 2.5);
    ctx.lineTo(48, 8);
    ctx.closePath();
    ctx.fill();
    // Precision tip
    this.metalStroke(ctx, 3);
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();
    // Energy glow at tip while squeezing
    if (squeeze > 0.05) {
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
      glow.addColorStop(0, `rgba(251, 191, 36, ${0.35 * squeeze})`);
      glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
