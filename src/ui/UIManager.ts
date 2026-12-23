import type { GameEngine, HudData } from '../engine/GameEngine';
import type { ScoreBreakdown } from '../game/ScoringSystem';
import type { Pimple } from '../game/Pimple';
import { PIMPLE_TYPES, RARITY_COLORS, RARITY_LABELS } from '../config/pimpleTypes';
import { TOOLS } from '../config/tools';
import { ACHIEVEMENT_INFO } from '../game/SaveManager';

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Element #${id} not found`);
  return el;
}

export class UIManager {
  private engine: GameEngine;
  private audioClick: () => void;

  // HUD elements
  private hud = $('hud');
  private hudScore = $('hud-score');
  private hudCombo = $('hud-combo');
  private hudCoins = $('hud-coins');
  private hudPimpleName = $('hud-pimple-name');
  private hudPimpleRarity = $('hud-pimple-rarity');
  private pressureFill = $('pressure-fill');
  private pressureSweetSpot = $('pressure-sweet-spot');
  private pressureHint = $('pressure-hint');
  private hudLength = $('hud-length');
  private lengthFill = $('length-fill');
  private popups = $('popups');

  // Screens
  private screenStart = $('screen-start');
  private screenResult = $('screen-result');
  private screenShop = $('screen-shop');
  private screenCollection = $('screen-collection');

  private lastCombo = 1;
  private leaderboardRequest = 0;

  constructor(engine: GameEngine, onClick: () => void) {
    this.engine = engine;
    this.audioClick = onClick;
    this.bindButtons();
    this.refreshStartStats();
  }

  private bindButtons(): void {
    $('btn-play').addEventListener('click', () => {
      this.audioClick();
      this.engine.startGame();
    });
    $('btn-next').addEventListener('click', () => {
      this.audioClick();
      this.engine.nextPimple();
    });
    $('btn-menu').addEventListener('click', () => {
      this.audioClick();
      this.engine.goToMenu();
      this.refreshStartStats();
    });
    $('btn-shop').addEventListener('click', () => {
      this.audioClick();
      this.showShop();
    });
    $('btn-result-shop').addEventListener('click', () => {
      this.audioClick();
      this.showShop();
    });
    $('btn-shop-back').addEventListener('click', () => {
      this.audioClick();
      this.hideShop();
    });
    $('btn-collection').addEventListener('click', () => {
      this.audioClick();
      this.showCollection();
    });
    $('btn-collection-back').addEventListener('click', () => {
      this.audioClick();
      this.hideCollection();
    });
    $('btn-reset').addEventListener('click', () => {
      if (confirm('Hapus semua data progres? Tindakan ini tidak bisa dibatalkan.')) {
        this.engine.save.reset();
        this.refreshStartStats();
      }
    });
  }

  // ===== Phase / screen management =====

  onPhaseChange(phase: string): void {
    this.screenStart.classList.toggle('hidden', phase !== 'menu');
    this.screenResult.classList.toggle('hidden', phase !== 'result');
    this.hud.classList.toggle('hidden', phase === 'menu');
    if (phase === 'menu') {
      this.hideShop();
      this.hideCollection();
      this.refreshStartStats();
    }
  }

  // ===== HUD =====

  updateHud(data: HudData): void {
    this.hudScore.textContent = data.score.toLocaleString('id-ID');
    this.hudCoins.textContent = `🪙 ${data.coins.toLocaleString('id-ID')}`;
    this.hudPimpleName.textContent = data.pimpleName;

    // Combo with bump animation
    const comboText = `x${data.combo.toFixed(1)}`;
    if (this.hudCombo.textContent !== comboText) {
      this.hudCombo.textContent = comboText;
      if (data.combo > this.lastCombo) {
        this.hudCombo.classList.add('bump');
        setTimeout(() => this.hudCombo.classList.remove('bump'), 100);
      }
    }
    this.lastCombo = data.combo;

    // Rarity badge
    const rarityColor = RARITY_COLORS[data.pimpleRarity as keyof typeof RARITY_COLORS] ?? '#999';
    const rarityLabel = RARITY_LABELS[data.pimpleRarity as keyof typeof RARITY_LABELS] ?? data.pimpleRarity;
    this.hudPimpleRarity.textContent = rarityLabel;
    this.hudPimpleRarity.style.background = `${rarityColor}22`;
    this.hudPimpleRarity.style.color = rarityColor;
    this.hudPimpleRarity.style.border = `1px solid ${rarityColor}55`;

    // Pressure bar
    this.pressureFill.style.width = `${data.pressure * 100}%`;
    const [lo, hi] = data.sweetSpot;
    this.pressureSweetSpot.style.left = `${lo * 100}%`;
    this.pressureSweetSpot.style.width = `${(hi - lo) * 100}%`;

    // Hint
    this.pressureHint.textContent = data.hint;
    this.pressureHint.className = 'pressure-hint';
    if (data.hintType === 'good') this.pressureHint.classList.add('good');
    if (data.hintType === 'danger') this.pressureHint.classList.add('danger');

    // Length
    this.hudLength.textContent = data.lengthMm.toFixed(1);
    this.lengthFill.style.width = `${Math.min(100, (data.lengthMm / data.maxLengthMm) * 100)}%`;
  }

  showPopup(text: string, x: number, y: number, type: 'score' | 'damage' | 'bonus'): void {
    const el = document.createElement('div');
    el.className = `score-popup ${type === 'damage' ? 'damage' : type === 'bonus' ? 'bonus' : ''}`;
    el.textContent = text;
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = (x / (canvas.width / dpr)) * 100;
    const py = (y / (canvas.height / dpr)) * 100;
    el.style.left = `${px}%`;
    el.style.top = `${py}%`;
    this.popups.appendChild(el);
    setTimeout(() => el.remove(), 1300);
  }

  // ===== Result screen =====

  showResult(result: ScoreBreakdown, pimple: Pimple): void {
    const title = $('result-title');
    const rating = $('result-rating');
    const breakdown = $('result-breakdown');
    const totalScore = $('result-total-score');
    const coins = $('result-coins');

    if (result.rating === 'S') {
      title.textContent = 'SEMPURNA!';
      title.className = 'result-title perfect';
    } else if (pimple.state === 'damaged') {
      title.textContent = 'KULIT RUSAK!';
      title.className = 'result-title damaged';
    } else if (pimple.state === 'ruptured') {
      title.textContent = 'EKSTRAKSI TERPUTUS';
      title.className = 'result-title';
    } else {
      title.textContent = 'EKSTRAKSI SELESAI!';
      title.className = 'result-title';
    }

    const stars = '★'.repeat(result.ratingStars) + '☆'.repeat(5 - result.ratingStars);
    rating.textContent = stars;
    rating.style.color = result.rating === 'S' ? '#fbbf24' : result.rating === 'A' ? '#4ade80' : result.rating === 'B' ? '#60a5fa' : '#b8a894';

    const rows: { label: string; value: string; cls?: string }[] = [
      {
        label: `Panjang (${result.lengthMm.toFixed(1)} mm × ${pimple.config.basePointPerMm})`,
        value: `+${result.baseScore.toLocaleString('id-ID')}`,
        cls: 'positive',
      },
      {
        label: `Combo Bonus (x${result.comboMultiplier.toFixed(1)})`,
        value: `+${result.comboBonus.toLocaleString('id-ID')}`,
        cls: 'positive',
      },
    ];
    if (result.intactBonus > 0) {
      rows.push({
        label: 'Root Utuh Bonus (+50%)',
        value: `+${result.intactBonus.toLocaleString('id-ID')}`,
        cls: 'positive',
      });
    }
    if (result.damagePenalty > 0) {
      rows.push({
        label: `Penalti Kerusakan (${pimple.damageEvents.length}x)`,
        value: `-${result.damagePenalty.toLocaleString('id-ID')}`,
        cls: 'negative',
      });
    }
    if (pimple.state === 'ruptured') {
      rows.push({ label: 'Penalti Terputus (×0.5)', value: '', cls: 'negative' });
    }
    if (pimple.state === 'damaged') {
      rows.push({ label: 'Penalti Kulit Rusak (×0.25)', value: '', cls: 'negative' });
    }

    breakdown.innerHTML = rows
      .map(
        (r) => `
      <div class="result-row">
        <span class="row-label">${r.label}</span>
        <span class="row-value ${r.cls ?? ''}">${r.value}</span>
      </div>`,
      )
      .join('');

    totalScore.textContent = result.totalScore.toLocaleString('id-ID');
    coins.textContent = `+${result.coinsEarned} 🪙`;
  }

  // ===== Start screen =====

  refreshStartStats(): void {
    const s = this.engine.save.snapshot;
    const el = $('start-stats');
    const totalM = (s.totalLengthMm / 1000).toFixed(2);
    el.innerHTML = `
      <div class="start-stat"><span class="stat-value">${s.totalExtractions}</span><span class="stat-label">Ekstraksi</span></div>
      <div class="start-stat"><span class="stat-value">${totalM}m</span><span class="stat-label">Total Lemak</span></div>
      <div class="start-stat"><span class="stat-value">${s.highScore.toLocaleString('id-ID')}</span><span class="stat-label">High Score</span></div>
      <div class="start-stat"><span class="stat-value">Lv.${s.playerLevel}</span><span class="stat-label">Level</span></div>
      <div class="start-stat"><span class="stat-value">${s.coins}</span><span class="stat-label">Koin</span></div>
    `;
    void this.refreshLeaderboard();
  }

  private async refreshLeaderboard(): Promise<void> {
    const requestId = ++this.leaderboardRequest;
    const list = $('leaderboard-list');
    list.textContent = 'Memuat leaderboard...';
    const entries = await this.engine.cloud.getLeaderboard(5);
    if (requestId !== this.leaderboardRequest) return;
    list.replaceChildren();

    if (entries === null) {
      const offline = document.createElement('div');
      offline.className = 'leaderboard-empty';
      offline.textContent = 'Mode offline — skor disimpan di perangkat ini.';
      list.appendChild(offline);
      return;
    }
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'leaderboard-empty';
      empty.textContent = 'Belum ada skor. Jadilah yang pertama!';
      list.appendChild(empty);
      return;
    }

    entries.forEach((entry, index) => {
      const row = document.createElement('div');
      row.className = 'leaderboard-row';
      const rank = document.createElement('span');
      rank.className = 'leaderboard-rank';
      rank.textContent = `${index + 1}`;
      const name = document.createElement('span');
      name.className = 'leaderboard-name';
      name.textContent = entry.playerName;
      const score = document.createElement('span');
      score.className = 'leaderboard-score';
      score.textContent = entry.score.toLocaleString('id-ID');
      row.append(rank, name, score);
      list.appendChild(row);
    });
  }

  // ===== Shop =====

  private shopReturnTo: 'menu' | 'result' = 'menu';

  showShop(): void {
    if (!this.screenResult.classList.contains('hidden')) {
      this.shopReturnTo = 'result';
    } else {
      this.shopReturnTo = 'menu';
    }
    this.screenStart.classList.add('hidden');
    this.screenResult.classList.add('hidden');
    this.screenShop.classList.remove('hidden');
    this.renderShop();
  }

  hideShop(): void {
    this.screenShop.classList.add('hidden');
    if (this.shopReturnTo === 'result') {
      this.screenResult.classList.remove('hidden');
    } else {
      this.screenStart.classList.remove('hidden');
      this.refreshStartStats();
    }
  }

  private renderShop(): void {
    const save = this.engine.save.snapshot;
    $('shop-coins').textContent = save.coins.toLocaleString('id-ID');
    const grid = $('shop-items');
    grid.innerHTML = '';

    for (const tool of TOOLS) {
      const owned = save.ownedTools.includes(tool.id);
      const equipped = save.equippedTool === tool.id;
      const canAfford = save.coins >= tool.price;

      const item = document.createElement('div');
      item.className = `shop-item ${equipped ? 'equipped' : ''}`;
      item.innerHTML = `
        <div class="shop-item-icon">${tool.icon}</div>
        <div class="shop-item-info">
          <div class="shop-item-name">${tool.name}</div>
          <div class="shop-item-desc">${tool.description}</div>
        </div>
        <div class="shop-item-action"></div>
      `;

      const action = item.querySelector('.shop-item-action')!;
      if (equipped) {
        action.innerHTML = `<span style="color:var(--green);font-weight:700;font-size:13px;">✓ Dipakai</span>`;
      } else if (owned) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-secondary btn-small';
        btn.textContent = 'Pakai';
        btn.addEventListener('click', () => {
          this.audioClick();
          this.engine.save.equipTool(tool.id);
          this.renderShop();
        });
        action.appendChild(btn);
      } else {
        const btn = document.createElement('button');
        btn.className = 'btn btn-primary btn-small';
        btn.innerHTML = `<span class="shop-item-price">🪙 ${tool.price}</span>`;
        btn.disabled = !canAfford;
        btn.addEventListener('click', () => {
          if (this.engine.save.buyTool(tool.id, tool.price)) {
            this.audioClick();
            this.engine.save.equipTool(tool.id);
            this.renderShop();
          }
        });
        action.appendChild(btn);
      }

      grid.appendChild(item);
    }
  }

  // ===== Collection =====

  showCollection(): void {
    this.screenStart.classList.add('hidden');
    this.screenCollection.classList.remove('hidden');
    this.renderCollection();
  }

  hideCollection(): void {
    this.screenCollection.classList.add('hidden');
    this.screenStart.classList.remove('hidden');
  }

  private renderCollection(): void {
    const save = this.engine.save.snapshot;
    const grid = $('collection-grid');
    grid.innerHTML = '';

    for (const type of PIMPLE_TYPES) {
      const count = save.pimpleCounts[type.id] ?? 0;
      const unlocked = save.playerLevel >= type.minLevel;
      const color = RARITY_COLORS[type.rarity];
      const label = RARITY_LABELS[type.rarity];

      const item = document.createElement('div');
      item.className = `collection-item ${unlocked ? '' : 'locked'}`;
      item.innerHTML = `
        <div class="collection-item-name" style="color:${color}">${type.name}</div>
        <span class="rarity-badge" style="background:${color}22;color:${color};border:1px solid ${color}55;">${label}</span>
        <div class="collection-item-desc" style="margin-top:6px;">${unlocked ? type.description : `Terkunci — mencapai Level ${type.minLevel}`}</div>
        <div class="collection-item-stats">
          <span>🧪 Viskositas: ${type.viscosity}</span>
          <span>📏 Maks: ${type.maxLengthMm} mm</span>
          <span>⭐ ${type.basePointPerMm} poin/mm</span>
        </div>
        <div class="collection-item-count">Diekstrak: ${count}x</div>
      `;
      grid.appendChild(item);
    }

    // Achievements section
    const achDiv = document.createElement('div');
    achDiv.style.gridColumn = '1 / -1';
    achDiv.innerHTML = `<h3 style="margin:12px 0 8px;font-size:16px;">🏆 Achievements (${save.achievements.length}/${Object.keys(ACHIEVEMENT_INFO).length})</h3>`;
    grid.appendChild(achDiv);

    for (const [id, info] of Object.entries(ACHIEVEMENT_INFO)) {
      const unlocked = save.achievements.includes(id);
      const item = document.createElement('div');
      item.className = `collection-item ${unlocked ? '' : 'locked'}`;
      item.innerHTML = `
        <div class="collection-item-name">${info.icon} ${info.name}</div>
        <div class="collection-item-desc">${info.desc}</div>
      `;
      grid.appendChild(item);
    }
  }
}
