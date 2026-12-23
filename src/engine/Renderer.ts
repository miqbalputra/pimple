import type { Pimple } from '../game/Pimple';
import type { PimpleTypeConfig } from '../config/pimpleTypes';
import { HandRenderer } from './HandRenderer';

interface SkinHair {
  x: number;
  y: number;
  angle: number;
  length: number;
  curve: number;
  alpha: number;
}

interface BloodSpot {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

/** Deterministic hash-based value noise. */
function hash2(x: number, y: number, seed: number): number {
  let h = x * 374761393 + y * 668265263 + seed * 1442695040888963407;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function valueNoise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed);
  const b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed);
  const d = hash2(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x: number, y: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq, seed + i * 17) * amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

/**
 * Canvas 2D renderer with layered realism:
 * - Pre-rendered procedural skin texture (multi-octave noise, thousands of
 *   pores, dermatoglyphic lines, vellus hair, tone variation, specular sheen)
 * - Subsurface-scattering-like warm gradients
 * - Pimple bump with spherical shading, irregular inflammation, deformation
 * - Glossy tapered sebum strand with per-type layered colors
 * - Damage: redness pulse, blood spots, swelling
 * - Healing crater after extraction
 */
export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;

  // Pre-rendered skin texture (offscreen)
  private skinCanvas: HTMLCanvasElement | null = null;
  private hairs: SkinHair[] = [];
  private bloodSpots: BloodSpot[] = [];

  private time = 0;

  readonly hand = new HandRenderer();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D not supported');
    this.ctx = ctx;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = this.width * this.dpr;
    this.canvas.height = this.height * this.dpr;
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.hand.setViewport(this.width, this.height);
    this.renderSkinTexture();
  }

  get centerX(): number {
    return this.width / 2;
  }

  get centerY(): number {
    return this.height / 2;
  }

  addBloodSpot(x: number, y: number): void {
    this.bloodSpots.push({
      x,
      y,
      r: 2 + Math.random() * 5,
      alpha: 0.5 + Math.random() * 0.4,
    });
    if (this.bloodSpots.length > 30) this.bloodSpots.shift();
  }

  clearBloodSpots(): void {
    this.bloodSpots = [];
  }

  // ===== Pre-rendered skin texture =====

  private renderSkinTexture(): void {
    const w = this.width;
    const h = this.height;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d');
    if (!ctx) return;

    // --- Base: warm skin gradient lit from top-left ---
    const g = ctx.createRadialGradient(
      w * 0.35,
      h * 0.3,
      50,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.85,
    );
    g.addColorStop(0, '#eec09f');
    g.addColorStop(0.35, '#e0a87e');
    g.addColorStop(0.65, '#cc8f62');
    g.addColorStop(1, '#a96f45');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // --- Multi-octave noise for organic tone variation ---
    const img = ctx.getImageData(0, 0, w, h);
    const data = img.data;
    const seed = 1337;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const idx = (y * w + x) * 4;
        // Large scale blotchiness + medium variation + fine grain
        const n1 = fbm(x / 180, y / 180, seed, 4);
        const n2 = fbm(x / 28, y / 28, seed + 100, 3);
        const grain = hash2(x, y, seed + 200);
        const tone = (n1 - 0.5) * 26 + (n2 - 0.5) * 14 + (grain - 0.5) * 7;
        // Warm redness variation (subsurface blood flow feel)
        const red = fbm(x / 240 + 50, y / 240 + 50, seed + 300, 3);
        data[idx] = Math.max(0, Math.min(255, data[idx] + tone + (red - 0.5) * 18));
        data[idx + 1] = Math.max(0, Math.min(255, data[idx + 1] + tone * 0.8 + (red - 0.5) * 6));
        data[idx + 2] = Math.max(0, Math.min(255, data[idx + 2] + tone * 0.6));
      }
    }
    ctx.putImageData(img, 0, 0);

    // --- Broad warm/cool tone spots (subsurface scattering feel) ---
    for (let i = 0; i < 46; i++) {
      const sx = Math.random() * w;
      const sy = Math.random() * h;
      const sr = 50 + Math.random() * 160;
      const warm = Math.random() > 0.45;
      const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      rg.addColorStop(
        0,
        warm ? 'rgba(215, 130, 105, 0.05)' : 'rgba(245, 215, 170, 0.05)',
      );
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
    }

    // --- Thousands of fine pores, clustered organically ---
    const poreCount = Math.floor((w * h) / 900);
    for (let i = 0; i < poreCount; i++) {
      // Cluster pores using noise so distribution is natural
      const px = Math.random() * w;
      const py = Math.random() * h;
      const cluster = fbm(px / 90, py / 90, seed + 400, 3);
      if (cluster < 0.42 && Math.random() > 0.25) continue;
      const pr = 0.35 + Math.random() * 1.1;
      const darkness = 0.05 + Math.random() * 0.12;
      // Pore shadow
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(90, 45, 25, ${darkness})`;
      ctx.fill();
      // Pore edge highlight (depth cue)
      ctx.beginPath();
      ctx.arc(px - pr * 0.35, py - pr * 0.35, pr * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 225, 190, ${darkness * 0.7})`;
      ctx.fill();
    }

    // --- Dermatoglyphic fine skin lines ---
    ctx.lineWidth = 0.5;
    const lineCount = Math.floor((w * h) / 5200);
    for (let i = 0; i < lineCount; i++) {
      const lx = Math.random() * w;
      const ly = Math.random() * h;
      const len = 8 + Math.random() * 26;
      const angle = Math.random() * Math.PI * 2;
      const bend = (Math.random() - 0.5) * 0.8;
      const ex = lx + Math.cos(angle) * len;
      const ey = ly + Math.sin(angle) * len;
      const mx = lx + Math.cos(angle + bend) * len * 0.5;
      const my = ly + Math.sin(angle + bend) * len * 0.5;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.strokeStyle = `rgba(120, 70, 45, ${0.05 + Math.random() * 0.07})`;
      ctx.stroke();
      // Highlight side of the line
      ctx.beginPath();
      ctx.moveTo(lx + 0.7, ly + 0.7);
      ctx.quadraticCurveTo(mx + 0.7, my + 0.7, ex + 0.7, ey + 0.7);
      ctx.strokeStyle = 'rgba(255, 225, 195, 0.04)';
      ctx.stroke();
    }

    // --- Vellus hair (fine peach fuzz) ---
    this.hairs = [];
    const hairCount = Math.floor((w * h) / 26000);
    for (let i = 0; i < hairCount; i++) {
      this.hairs.push({
        x: Math.random() * w,
        y: Math.random() * h,
        angle: Math.random() * Math.PI * 2,
        length: 8 + Math.random() * 18,
        curve: (Math.random() - 0.5) * 0.6,
        alpha: 0.1 + Math.random() * 0.14,
      });
    }
    for (const hair of this.hairs) {
      const ex = hair.x + Math.cos(hair.angle) * hair.length;
      const ey = hair.y + Math.sin(hair.angle) * hair.length;
      const mx = hair.x + Math.cos(hair.angle + hair.curve) * hair.length * 0.5;
      const my = hair.y + Math.sin(hair.angle + hair.curve) * hair.length * 0.5;
      ctx.beginPath();
      ctx.moveTo(hair.x, hair.y);
      ctx.quadraticCurveTo(mx, my, ex, ey);
      ctx.strokeStyle = `rgba(70, 40, 22, ${hair.alpha})`;
      ctx.lineWidth = 0.55;
      ctx.stroke();
      // Hair root shadow
      ctx.beginPath();
      ctx.arc(hair.x, hair.y, 0.8, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(60, 30, 15, ${hair.alpha + 0.1})`;
      ctx.fill();
    }

    // --- Specular sheen (skin oil, lit from top-left) ---
    const sheen = ctx.createLinearGradient(0, 0, w * 0.6, h);
    sheen.addColorStop(0, 'rgba(255, 240, 220, 0.07)');
    sheen.addColorStop(0.4, 'rgba(255, 240, 220, 0.02)');
    sheen.addColorStop(1, 'rgba(255, 240, 220, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    this.skinCanvas = off;
  }

  // ===== Main render =====

  render(
    pimple: Pimple | null,
    dt: number,
    inputActive: boolean,
    inputX: number,
    inputY: number,
    pressure: number,
    toolId: string,
  ): void {
    this.time += dt;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // Pre-rendered skin
    if (this.skinCanvas) {
      ctx.drawImage(this.skinCanvas, 0, 0, this.width, this.height);
    }

    if (pimple) {
      this.drawPimpleArea(pimple);
      this.drawPimple(pimple);
      if (pimple.rope) {
        this.drawSebumStrand(pimple);
      }
      this.drawDamageEffects(pimple);
      if (pimple.isDone && pimple.holeOpenness > 0) {
        this.drawHealingCrater(pimple);
      }
    }

    // Hand + tool layer (above the pimple, below UI feedback)
    this.hand.render(ctx, toolId);

    if (inputActive && pimple && !pimple.isDone) {
      this.drawPressureRing(inputX, inputY, pressure, pimple);
    }

    this.drawVignette();
  }

  // ===== Pimple =====

  private drawPimpleArea(pimple: Pimple): void {
    const ctx = this.ctx;
    const { x, y, radius } = pimple;
    const inflammationRadius = radius * (2.6 + pimple.redness * 2.2 + pimple.swelling * 2);

    // Irregular inflammation: several offset radial gradients
    const redAlpha = 0.12 + pimple.redness * 0.32;
    const lobes = 5;
    for (let i = 0; i < lobes; i++) {
      const angle = (i / lobes) * Math.PI * 2 + pimple.poreSeed;
      const offset = radius * (0.4 + hash2(i, 7, pimple.poreSeed) * 0.5);
      const lx = x + Math.cos(angle) * offset;
      const ly = y + Math.sin(angle) * offset;
      const lr = inflammationRadius * (0.55 + hash2(i, 13, pimple.poreSeed) * 0.35);
      const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
      halo.addColorStop(0, `rgba(215, 75, 55, ${redAlpha / lobes + 0.04})`);
      halo.addColorStop(0.6, `rgba(205, 95, 75, ${redAlpha / lobes})`);
      halo.addColorStop(1, 'rgba(205, 95, 75, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2);
    }

    // Central redness
    const core = ctx.createRadialGradient(x, y, radius * 0.3, x, y, inflammationRadius * 0.7);
    core.addColorStop(0, `rgba(220, 90, 70, ${redAlpha * 0.8})`);
    core.addColorStop(1, 'rgba(220, 90, 70, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(
      x - inflammationRadius,
      y - inflammationRadius,
      inflammationRadius * 2,
      inflammationRadius * 2,
    );
  }

  private drawPimple(pimple: Pimple): void {
    const ctx = this.ctx;
    const { x, y, radius, config } = pimple;

    if (pimple.state === 'extracted' || pimple.state === 'ruptured' || pimple.state === 'damaged') {
      this.drawFlattenedPimple(pimple);
      return;
    }

    const deform = pimple.isActive ? pimple.pressure * 0.25 : 0;
    const swell = 1 + pimple.swelling * 0.25 - deform * 0.4;
    const r = radius * swell;
    const bumpH = config.bumpHeight * (1 - pimple.progress * 0.7);
    const bx = x + pimple.bumpOffsetX;
    const by = y + pimple.bumpOffsetY;

    // Contact shadow under bump
    ctx.beginPath();
    ctx.ellipse(bx + r * 0.08, by + r * 0.14, r * 1.08, r * 0.92, 0, 0, Math.PI * 2);
    const shadowG = ctx.createRadialGradient(bx, by, r * 0.6, bx, by, r * 1.15);
    shadowG.addColorStop(0, 'rgba(90, 45, 25, 0.28)');
    shadowG.addColorStop(1, 'rgba(90, 45, 25, 0)');
    ctx.fillStyle = shadowG;
    ctx.fill();

    // Main bump — multi-stop spherical shading
    const bumpGrad = ctx.createRadialGradient(
      bx - r * 0.35,
      by - r * 0.4,
      r * 0.05,
      bx,
      by,
      r * 1.12,
    );
    const hue = this.getSkinHueForType(config);
    bumpGrad.addColorStop(0, hue.hi);
    bumpGrad.addColorStop(0.25, hue.light);
    bumpGrad.addColorStop(0.55, hue.mid);
    bumpGrad.addColorStop(0.8, hue.dark);
    bumpGrad.addColorStop(0.95, hue.darker);
    bumpGrad.addColorStop(1, 'rgba(130, 70, 45, 0)');

    ctx.beginPath();
    ctx.ellipse(bx, by, r, r * (0.9 + bumpH * 0.18), 0, 0, Math.PI * 2);
    ctx.fillStyle = bumpGrad;
    ctx.fill();

    // Rim light from bottom-right (bounce light)
    ctx.beginPath();
    ctx.ellipse(bx, by, r * 0.98, r * (0.88 + bumpH * 0.18), 0, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = 'rgba(255, 205, 165, 0.12)';
    ctx.lineWidth = r * 0.08;
    ctx.stroke();

    // Specular highlight (oily skin)
    const specR = r * 0.3;
    const spec = ctx.createRadialGradient(
      bx - r * 0.32,
      by - r * 0.38,
      0,
      bx - r * 0.32,
      by - r * 0.38,
      specR,
    );
    spec.addColorStop(0, 'rgba(255, 245, 230, 0.35)');
    spec.addColorStop(0.5, 'rgba(255, 240, 220, 0.12)');
    spec.addColorStop(1, 'rgba(255, 240, 220, 0)');
    ctx.fillStyle = spec;
    ctx.fillRect(bx - r, by - r, r * 2, r * 2);

    // Type-specific top features
    this.drawPimpleTop(pimple, bx, by, r);

    // Pressure deformation: tension lines + flattening
    if (pimple.isActive && pimple.pressure > 0.2) {
      this.drawDeformationLines(pimple, bx, by, r);
    }
  }

  private getSkinHueForType(config: PimpleTypeConfig): {
    hi: string;
    light: string;
    mid: string;
    dark: string;
    darker: string;
  } {
    const shift = config.skinToneShift;
    const red = config.redness;
    const r = Math.round(232 - red * 35 + shift * 20);
    const g = Math.round(183 - red * 65 - shift * 10);
    const b = Math.round(152 - red * 55);
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    return {
      hi: `rgb(${clamp(r + 32)}, ${clamp(g + 26)}, ${clamp(b + 20)})`,
      light: `rgb(${clamp(r + 14)}, ${clamp(g + 10)}, ${clamp(b + 7)})`,
      mid: `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`,
      dark: `rgb(${clamp(r - 42)}, ${clamp(g - 38)}, ${clamp(b - 30)})`,
      darker: `rgb(${clamp(r - 75)}, ${clamp(g - 65)}, ${clamp(b - 50)})`,
    };
  }

  private drawPimpleTop(pimple: Pimple, bx: number, by: number, r: number): void {
    const ctx = this.ctx;
    const { config } = pimple;

    switch (config.shape) {
      case 'open-comedo': {
        // Stretched open pore with oxidized dark plug
        const poreR = r * 0.38;
        // Pore crater shadow
        ctx.beginPath();
        ctx.ellipse(bx, by, poreR * 1.25, poreR * 1.0, 0, 0, Math.PI * 2);
        const rimG = ctx.createRadialGradient(bx, by, poreR * 0.7, bx, by, poreR * 1.25);
        rimG.addColorStop(0, 'rgba(50, 25, 12, 0.55)');
        rimG.addColorStop(1, 'rgba(50, 25, 12, 0)');
        ctx.fillStyle = rimG;
        ctx.fill();
        // Dark plug with textured surface
        ctx.beginPath();
        ctx.ellipse(bx, by, poreR, poreR * 0.82, 0, 0, Math.PI * 2);
        const pg = ctx.createRadialGradient(bx - poreR * 0.2, by - poreR * 0.2, 0, bx, by, poreR);
        pg.addColorStop(0, '#241608');
        pg.addColorStop(0.5, config.coreColor);
        pg.addColorStop(0.85, '#0d0804');
        pg.addColorStop(1, '#000000');
        ctx.fillStyle = pg;
        ctx.fill();
        // Plug texture speckles
        for (let i = 0; i < 8; i++) {
          const a = hash2(i, 3, pimple.poreSeed) * Math.PI * 2;
          const d = hash2(i, 9, pimple.poreSeed) * poreR * 0.7;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(a) * d, by + Math.sin(a) * d * 0.8, 0.6, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(120, 90, 50, 0.25)';
          ctx.fill();
        }
        // Moist rim highlight
        ctx.beginPath();
        ctx.ellipse(bx, by + poreR * 0.15, poreR * 1.12, poreR * 0.95, 0, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.strokeStyle = 'rgba(255, 210, 170, 0.2)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        break;
      }
      case 'closed-bump': {
        // Translucent skin over white sebum — visible creamy content
        const spotR = r * 0.34;
        const sy = by - r * 0.12;
        ctx.beginPath();
        ctx.ellipse(bx, sy, spotR, spotR * 0.85, 0, 0, Math.PI * 2);
        const wg = ctx.createRadialGradient(bx, sy, 0, bx, sy, spotR);
        wg.addColorStop(0, 'rgba(252, 248, 236, 0.95)');
        wg.addColorStop(0.45, 'rgba(245, 236, 210, 0.75)');
        wg.addColorStop(0.8, 'rgba(235, 220, 185, 0.35)');
        wg.addColorStop(1, 'rgba(235, 220, 185, 0)');
        ctx.fillStyle = wg;
        ctx.fill();
        // Taut shiny skin over the bump
        ctx.beginPath();
        ctx.ellipse(bx - spotR * 0.2, sy - spotR * 0.3, spotR * 0.35, spotR * 0.18, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.fill();
        break;
      }
      case 'inflamed': {
        // Pus head: yellow-white, glossy, slightly off-center
        const headR = r * 0.32;
        const hy = by - r * 0.18;
        const hx = bx + r * 0.05;
        // Inflamed ring around head
        ctx.beginPath();
        ctx.ellipse(hx, hy, headR * 1.5, headR * 1.3, 0, 0, Math.PI * 2);
        const ringG = ctx.createRadialGradient(hx, hy, headR * 0.8, hx, hy, headR * 1.5);
        ringG.addColorStop(0, 'rgba(230, 110, 80, 0.35)');
        ringG.addColorStop(1, 'rgba(230, 110, 80, 0)');
        ctx.fillStyle = ringG;
        ctx.fill();
        // Pus head body
        ctx.beginPath();
        ctx.ellipse(hx, hy, headR, headR * 0.88, 0, 0, Math.PI * 2);
        const hg = ctx.createRadialGradient(hx - headR * 0.25, hy - headR * 0.3, 0, hx, hy, headR);
        hg.addColorStop(0, '#fffdf2');
        hg.addColorStop(0.35, '#fdf3c0');
        hg.addColorStop(0.65, '#f0dc78');
        hg.addColorStop(0.9, '#d4b840');
        hg.addColorStop(1, 'rgba(170, 130, 35, 0.7)');
        ctx.fillStyle = hg;
        ctx.fill();
        // Wet specular highlight
        ctx.beginPath();
        ctx.ellipse(hx - headR * 0.3, hy - headR * 0.32, headR * 0.22, headR * 0.12, -0.45, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(hx + headR * 0.15, hy + headR * 0.2, headR * 0.1, headR * 0.06, 0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fill();
        break;
      }
      case 'deep-cyst': {
        // Deep, angry, no head — taut shiny skin over deep inflammation
        // Deep crease shadow at base
        ctx.beginPath();
        ctx.ellipse(bx, by + r * 0.35, r * 0.75, r * 0.28, 0, 0, Math.PI);
        const creaseG = ctx.createRadialGradient(bx, by + r * 0.35, 0, bx, by + r * 0.35, r * 0.75);
        creaseG.addColorStop(0, 'rgba(110, 45, 35, 0.3)');
        creaseG.addColorStop(1, 'rgba(110, 45, 35, 0)');
        ctx.fillStyle = creaseG;
        ctx.fill();
        // Taut shiny dome
        ctx.beginPath();
        ctx.ellipse(bx - r * 0.18, by - r * 0.32, r * 0.4, r * 0.22, -0.25, 0, Math.PI * 2);
        const domeG = ctx.createRadialGradient(
          bx - r * 0.18,
          by - r * 0.32,
          0,
          bx - r * 0.18,
          by - r * 0.32,
          r * 0.4,
        );
        domeG.addColorStop(0, 'rgba(255, 225, 205, 0.28)');
        domeG.addColorStop(1, 'rgba(255, 225, 205, 0)');
        ctx.fillStyle = domeG;
        ctx.fill();
        // Subtle visible veins (inflammation)
        ctx.strokeStyle = 'rgba(190, 90, 90, 0.12)';
        ctx.lineWidth = 0.8;
        for (let i = 0; i < 4; i++) {
          const a = hash2(i, 21, pimple.poreSeed) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(bx + Math.cos(a) * r * 0.9, by + Math.sin(a) * r * 0.9);
          ctx.quadraticCurveTo(
            bx + Math.cos(a + 0.3) * r * 1.4,
            by + Math.sin(a + 0.3) * r * 1.4,
            bx + Math.cos(a + 0.1) * r * 1.9,
            by + Math.sin(a + 0.1) * r * 1.9,
          );
          ctx.stroke();
        }
        break;
      }
      case 'giant-pore': {
        // Large gaping crater with dark compacted content
        const poreR = r * 0.52;
        // Raised rim (dilated pore wall)
        ctx.beginPath();
        ctx.ellipse(bx, by, poreR * 1.35, poreR * 1.12, 0, 0, Math.PI * 2);
        const rimG = ctx.createRadialGradient(bx, by, poreR * 0.9, bx, by, poreR * 1.35);
        rimG.addColorStop(0, 'rgba(140, 85, 50, 0.5)');
        rimG.addColorStop(0.7, 'rgba(190, 130, 90, 0.25)');
        rimG.addColorStop(1, 'rgba(190, 130, 90, 0)');
        ctx.fillStyle = rimG;
        ctx.fill();
        // Crater depth
        ctx.beginPath();
        ctx.ellipse(bx, by, poreR, poreR * 0.85, 0, 0, Math.PI * 2);
        const pg = ctx.createRadialGradient(bx, by - poreR * 0.1, 0, bx, by, poreR);
        pg.addColorStop(0, '#000000');
        pg.addColorStop(0.4, '#0a0604');
        pg.addColorStop(0.75, config.coreColor);
        pg.addColorStop(1, '#3a2a18');
        ctx.fillStyle = pg;
        ctx.fill();
        // Compacted content texture (visible worm texture deep inside)
        for (let i = 0; i < 12; i++) {
          const a = hash2(i, 5, pimple.poreSeed) * Math.PI * 2;
          const d = hash2(i, 11, pimple.poreSeed) * poreR * 0.75;
          ctx.beginPath();
          ctx.ellipse(
            bx + Math.cos(a) * d,
            by + Math.sin(a) * d * 0.8,
            1.5 + hash2(i, 17, pimple.poreSeed) * 2,
            0.8,
            a,
            0,
            Math.PI * 2,
          );
          ctx.fillStyle = `rgba(130, 100, 60, ${0.15 + hash2(i, 23, pimple.poreSeed) * 0.2})`;
          ctx.fill();
        }
        // Inner rim shadow (depth)
        ctx.beginPath();
        ctx.ellipse(bx, by, poreR * 1.05, poreR * 0.9, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.lineWidth = 3;
        ctx.stroke();
        // Outer rim highlight
        ctx.beginPath();
        ctx.ellipse(bx, by - poreR * 0.06, poreR * 1.3, poreR * 1.08, 0, 1.05 * Math.PI, 1.95 * Math.PI);
        ctx.strokeStyle = 'rgba(255, 215, 175, 0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      }
    }
  }

  private drawDeformationLines(pimple: Pimple, bx: number, by: number, r: number): void {
    const ctx = this.ctx;
    const intensity = pimple.pressure;
    // Radiating tension lines
    ctx.lineWidth = 1;
    const lineCount = 10;
    for (let i = 0; i < lineCount; i++) {
      const angle = (i / lineCount) * Math.PI * 2 + this.time * 0.3;
      const inner = r * 0.85;
      const outer = r * (1.08 + intensity * 0.35);
      ctx.beginPath();
      ctx.moveTo(bx + Math.cos(angle) * inner, by + Math.sin(angle) * inner);
      ctx.lineTo(bx + Math.cos(angle) * outer, by + Math.sin(angle) * outer);
      ctx.strokeStyle = `rgba(130, 65, 45, ${intensity * 0.22})`;
      ctx.stroke();
    }
    // Blanching: skin turns pale under pressure
    if (intensity > 0.5) {
      const blanch = ctx.createRadialGradient(bx, by, r * 0.5, bx, by, r * 1.6);
      blanch.addColorStop(0, `rgba(255, 235, 215, ${(intensity - 0.5) * 0.25})`);
      blanch.addColorStop(1, 'rgba(255, 235, 215, 0)');
      ctx.fillStyle = blanch;
      ctx.fillRect(bx - r * 1.6, by - r * 1.6, r * 3.2, r * 3.2);
    }
  }

  private drawFlattenedPimple(pimple: Pimple): void {
    const ctx = this.ctx;
    const { x, y, radius } = pimple;
    const flatR = radius * (0.95 - pimple.holeOpenness * 0.25);

    // Flattened, discolored aftermath
    ctx.beginPath();
    ctx.ellipse(x, y, flatR, flatR * 0.85, 0, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(x, y, 0, x, y, flatR);
    g.addColorStop(0, `rgba(190, 110, 85, ${0.25 + pimple.redness * 0.3})`);
    g.addColorStop(0.6, 'rgba(205, 145, 115, 0.14)');
    g.addColorStop(1, 'rgba(205, 145, 115, 0)');
    ctx.fillStyle = g;
    ctx.fill();

    // Slight sheen where bump used to be
    ctx.beginPath();
    ctx.ellipse(x - flatR * 0.2, y - flatR * 0.25, flatR * 0.3, flatR * 0.15, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 235, 215, 0.1)';
    ctx.fill();
  }

  // ===== Sebum strand =====

  private drawSebumStrand(pimple: Pimple): void {
    const rope = pimple.rope;
    if (!rope) return;
    const ctx = this.ctx;
    const pts = rope.activePoints;
    if (pts.length < 2) return;

    const cfg = pimple.config;
    const baseWidth = this.getSebumWidth(cfg);

    // Soft shadow under strand for depth
    ctx.lineCap = 'round';
    for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const t = i / (pts.length - 1);
      const w = baseWidth * (1 - t * 0.5);
      ctx.beginPath();
      ctx.moveTo(p1.x + 2, p1.y + 3);
      ctx.lineTo(p2.x + 2, p2.y + 3);
      ctx.lineWidth = w;
      ctx.strokeStyle = 'rgba(80, 40, 20, 0.15)';
      ctx.stroke();
    }

    // Main strand body — layered colors along length
    for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const t = i / (pts.length - 1);
      const w = baseWidth * (1 - t * 0.5);

      const colorIdx = Math.floor(t * cfg.sebumColors.length * 2) % cfg.sebumColors.length;
      const color = cfg.sebumColors[colorIdx];

      // Dark edge (volume)
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineWidth = w;
      ctx.strokeStyle = color;
      ctx.stroke();

      // Glossy highlight strip
      if (w > 2.5) {
        ctx.beginPath();
        ctx.moveTo(p1.x - w * 0.18, p1.y - w * 0.18);
        ctx.lineTo(p2.x - w * 0.18, p2.y - w * 0.18);
        ctx.lineWidth = w * 0.3;
        ctx.strokeStyle = cfg.sebumHighlight;
        ctx.globalAlpha = 0.55;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Ribbon layers for cystic type
      if (cfg.sebumStyle === 'ribbon-layered' && w > 4) {
        ctx.beginPath();
        ctx.moveTo(p1.x + w * 0.2, p1.y + w * 0.1);
        ctx.lineTo(p2.x + w * 0.2, p2.y + w * 0.1);
        ctx.lineWidth = w * 0.15;
        ctx.strokeStyle = 'rgba(120, 90, 50, 0.35)';
        ctx.stroke();
      }
    }

    // Bulbous fresh tip
    const tip = pts[pts.length - 1];
    const tipR = baseWidth * 0.62;
    const tg = ctx.createRadialGradient(
      tip.x - tipR * 0.35,
      tip.y - tipR * 0.35,
      0,
      tip.x,
      tip.y,
      tipR,
    );
    tg.addColorStop(0, cfg.sebumHighlight);
    tg.addColorStop(0.35, cfg.sebumColors[0]);
    tg.addColorStop(1, cfg.sebumColors[cfg.sebumColors.length - 1]);
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, tipR, 0, Math.PI * 2);
    ctx.fillStyle = tg;
    ctx.fill();

    // Tip specular dot
    ctx.beginPath();
    ctx.arc(tip.x - tipR * 0.3, tip.y - tipR * 0.35, tipR * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fill();

    // Broken end (frayed, raw)
    if (rope.broken && rope.breakIndex > 0) {
      const bp = pts[pts.length - 1];
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, baseWidth * 0.45, 0, Math.PI * 2);
      const bg = ctx.createRadialGradient(bp.x, bp.y, 0, bp.x, bp.y, baseWidth * 0.45);
      bg.addColorStop(0, 'rgba(200, 100, 80, 0.8)');
      bg.addColorStop(1, 'rgba(150, 60, 45, 0.4)');
      ctx.fillStyle = bg;
      ctx.fill();
    }
  }

  private getSebumWidth(config: PimpleTypeConfig): number {
    switch (config.sebumStyle) {
      case 'solid-cylinder':
        return 8;
      case 'creamy-liquid':
        return 5.5;
      case 'pus-mix':
        return 7;
      case 'ribbon-layered':
        return 10;
      case 'worm-solid':
        return 12;
      default:
        return 7;
    }
  }

  // ===== Damage & healing =====

  private drawDamageEffects(pimple: Pimple): void {
    const ctx = this.ctx;

    for (const spot of this.bloodSpots) {
      ctx.beginPath();
      ctx.arc(spot.x, spot.y, spot.r, 0, Math.PI * 2);
      const bg = ctx.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, spot.r);
      bg.addColorStop(0, `rgba(175, 15, 15, ${spot.alpha})`);
      bg.addColorStop(0.55, `rgba(135, 10, 10, ${spot.alpha * 0.75})`);
      bg.addColorStop(1, 'rgba(100, 0, 0, 0)');
      ctx.fillStyle = bg;
      ctx.fill();
      // Wet highlight
      ctx.beginPath();
      ctx.arc(spot.x - spot.r * 0.25, spot.y - spot.r * 0.25, spot.r * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 150, 150, ${spot.alpha * 0.4})`;
      ctx.fill();
    }

    if (pimple.damage > 0.3 && !pimple.isDone) {
      const pulse = 0.5 + Math.sin(this.time * 8) * 0.5;
      const r = pimple.radius * 2.6;
      const g = ctx.createRadialGradient(pimple.x, pimple.y, 0, pimple.x, pimple.y, r);
      g.addColorStop(0, `rgba(255, 45, 45, ${0.12 + pulse * 0.1 * pimple.damage})`);
      g.addColorStop(1, 'rgba(255, 45, 45, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(pimple.x - r, pimple.y - r, r * 2, r * 2);
    }
  }

  private drawHealingCrater(pimple: Pimple): void {
    const ctx = this.ctx;
    const { x, y, radius } = pimple;
    const openness = pimple.holeOpenness;
    const craterR = radius * 0.38 * openness;

    if (craterR < 0.5) return;

    // Crater depth
    ctx.beginPath();
    ctx.ellipse(x, y, craterR, craterR * 0.8, 0, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(x, y, 0, x, y, craterR);
    g.addColorStop(0, `rgba(55, 20, 12, ${0.75 * openness})`);
    g.addColorStop(0.65, `rgba(115, 48, 35, ${0.55 * openness})`);
    g.addColorStop(1, 'rgba(160, 80, 60, 0)');
    ctx.fillStyle = g;
    ctx.fill();

    // Swollen rim
    ctx.beginPath();
    ctx.ellipse(x, y, craterR * 1.25, craterR * 1.05, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(225, 150, 120, ${0.35 * openness})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner shadow ring
    ctx.beginPath();
    ctx.ellipse(x, y - craterR * 0.08, craterR * 0.9, craterR * 0.72, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(40, 12, 8, ${0.3 * openness})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // ===== Pressure ring =====

  private drawPressureRing(x: number, y: number, pressure: number, pimple: Pimple): void {
    const ctx = this.ctx;
    const [lo, hi] = pimple.config.sweetSpot;
    const inSweet = pressure >= lo && pressure <= hi;
    const inDanger = pressure > 0.85;

    const ringR = 30 + pressure * 20;

    let color = 'rgba(96, 165, 250, 0.8)';
    if (inSweet) color = 'rgba(74, 222, 128, 0.9)';
    if (pressure > hi && !inDanger) color = 'rgba(251, 191, 36, 0.9)';
    if (inDanger) color = 'rgba(239, 68, 68, 0.95)';

    // Glow behind ring
    const glow = ctx.createRadialGradient(x, y, ringR * 0.5, x, y, ringR * 1.5);
    glow.addColorStop(0, color.replace(/[\d.]+\)$/, '0.15)'));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - ringR * 1.5, y - ringR * 1.5, ringR * 3, ringR * 3);

    ctx.beginPath();
    ctx.arc(x, y, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, ringR + 6, -Math.PI / 2, -Math.PI / 2 + pressure * Math.PI * 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();

    // Target ring around pimple
    const targetR = pimple.radius * 1.5;
    ctx.beginPath();
    ctx.arc(pimple.x, pimple.y, targetR, 0, Math.PI * 2);
    ctx.strokeStyle = inSweet ? 'rgba(74, 222, 128, 0.4)' : 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (inDanger) {
      const pulse = 0.5 + Math.sin(this.time * 15) * 0.5;
      ctx.beginPath();
      ctx.arc(x, y, ringR + 14 + pulse * 6, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.3 + pulse * 0.3})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // ===== Vignette =====

  private drawVignette(): void {
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(
      this.width / 2,
      this.height / 2,
      Math.min(this.width, this.height) * 0.42,
      this.width / 2,
      this.height / 2,
      Math.max(this.width, this.height) * 0.78,
    );
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(25, 8, 0, 0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.width, this.height);
  }
}
