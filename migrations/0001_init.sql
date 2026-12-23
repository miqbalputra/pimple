CREATE TABLE IF NOT EXISTS leaderboard (
  player_id TEXT PRIMARY KEY,
  player_name TEXT NOT NULL,
  score INTEGER NOT NULL,
  length_mm REAL NOT NULL,
  pimple_type TEXT NOT NULL,
  combo REAL NOT NULL,
  rating TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_score
ON leaderboard (score DESC, updated_at ASC);
