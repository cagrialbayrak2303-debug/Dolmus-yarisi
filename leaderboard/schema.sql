CREATE TABLE IF NOT EXISTS scores (
  route TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL CHECK(score > 0),
  created INTEGER NOT NULL,
  PRIMARY KEY(route, player_id)
);
CREATE INDEX IF NOT EXISTS score_ranking ON scores(route, score DESC, created ASC);
