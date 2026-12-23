const PLAYER_KEY = 'pimplepopper_player_v1';

export interface LeaderboardEntry {
  playerName: string;
  score: number;
  lengthMm: number;
  combo: number;
  rating: string;
  updatedAt: string;
}

export interface CloudScoreInput {
  score: number;
  lengthMm: number;
  pimpleType: string;
  combo: number;
  rating: string;
}

interface StoredPlayer {
  id: string;
  name: string;
}

function createPlayer(): StoredPlayer {
  const id = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `player-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
  return {
    id,
    name: `Player-${id.replace(/-/g, '').slice(0, 6)}`,
  };
}

export class CloudScores {
  private player: StoredPlayer;

  constructor() {
    this.player = this.loadPlayer();
  }

  private loadPlayer(): StoredPlayer {
    try {
      const raw = localStorage.getItem(PLAYER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredPlayer>;
        if (
          typeof parsed.id === 'string' &&
          /^[A-Za-z0-9-]{8,64}$/.test(parsed.id) &&
          typeof parsed.name === 'string' &&
          parsed.name.length > 0
        ) {
          return { id: parsed.id, name: parsed.name.slice(0, 24) };
        }
      }
      const player = createPlayer();
      localStorage.setItem(PLAYER_KEY, JSON.stringify(player));
      return player;
    } catch {
      return createPlayer();
    }
  }

  get enabled(): boolean {
    const forced = new URLSearchParams(location.search).get('cloud') === '1';
    const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    return forced || (!local && location.protocol === 'https:');
  }

  async submitScore(input: CloudScoreInput): Promise<boolean> {
    if (!this.enabled) return false;
    try {
      const response = await fetch('/api/scores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: this.player.id,
          playerName: this.player.name,
          ...input,
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async getLeaderboard(limit = 5): Promise<LeaderboardEntry[] | null> {
    if (!this.enabled) return null;
    try {
      const response = await fetch(`/api/leaderboard?limit=${limit}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!response.ok) return null;
      const data = await response.json() as { entries?: LeaderboardEntry[] };
      return Array.isArray(data.entries) ? data.entries : [];
    } catch {
      return null;
    }
  }
}
