-- Seed generated from the MongoDB Atlas export (2026-07-27).
-- Apply with: npx wrangler d1 execute worship-note --remote --file=db/seed/atlas-seed.sql

INSERT INTO songs (id, title, artist, original_key, time_signature, sections) VALUES (1, 'The Lord Will Provide', 'the passion', 'B', '4/4', '[{"name":"Intro","rows":["B  F#  C#m  E"]},{"name":"Stanza","rows":["B  F#  C#m  E  (2x)","B  F#  C#m-D#m-E"]},{"name":"Chorus","rows":["B  F#  C#m  E  (2x)"]},{"name":"Bridge","rows":["B  C#m  E  B"]}]');
INSERT INTO songs (id, title, artist, original_key, time_signature, sections) VALUES (2, 'Give Thanks', 'Don Moen', 'G', '4/4', '[{"name":"Stanza","rows":["G D Em Bm C G F-Em-D"]},{"name":"CHORUS","rows":["Bm Em Am D.","Bm Em F-Em-D"]}]');

INSERT INTO lineups (id, name, date, leader) VALUES (1, 'Sunday Worship', 1785139618, 'John Christian');
INSERT INTO lineup_entries (id, lineup_id, song_id, position, key) VALUES (1, 1, 1, 0, 'B');
INSERT INTO lineup_entries (id, lineup_id, song_id, position, key) VALUES (2, 1, 2, 1, 'C');
INSERT INTO lineups (id, name, date, leader) VALUES (2, 'Sunday Worship', 1785143436, '');
