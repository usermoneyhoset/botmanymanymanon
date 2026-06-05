import Database from "better-sqlite3";
import path from "path";

const db = new Database(path.join(process.cwd(), "bot.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS guild_settings (
    guild_id TEXT PRIMARY KEY,
    welcome_channel TEXT NOT NULL DEFAULT 'général',
    welcome_message TEXT NOT NULL DEFAULT 'Bienvenue {member} sur le serveur ! 🎉',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS giveaways (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    message_id TEXT,
    prize TEXT NOT NULL,
    host_id TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    ended INTEGER NOT NULL DEFAULT 0,
    winner_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS giveaway_participants (
    giveaway_id INTEGER NOT NULL REFERENCES giveaways(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    PRIMARY KEY (giveaway_id, user_id)
  );
`);

export interface GiveawayRow {
  id: number; guild_id: string; channel_id: string; message_id: string | null;
  prize: string; host_id: string; ends_at: string; ended: number; winner_id: string | null;
}

export function getGuildSettings(guildId: string) {
  return db.prepare("SELECT * FROM guild_settings WHERE guild_id = ?").get(guildId) as
    | { guild_id: string; welcome_channel: string; welcome_message: string } | undefined;
}
export function upsertGuildSettings(guildId: string, patch: { welcomeChannel?: string; welcomeMessage?: string }) {
  const existing = getGuildSettings(guildId);
  if (existing) {
    const sets: string[] = ["updated_at = datetime('now')"];
    const values: unknown[] = [];
    if (patch.welcomeChannel) { sets.push("welcome_channel = ?"); values.push(patch.welcomeChannel); }
    if (patch.welcomeMessage) { sets.push("welcome_message = ?"); values.push(patch.welcomeMessage); }
    values.push(guildId);
    db.prepare(`UPDATE guild_settings SET ${sets.join(", ")} WHERE guild_id = ?`).run(...values);
  } else {
    db.prepare("INSERT INTO guild_settings (guild_id, welcome_channel, welcome_message) VALUES (?, ?, ?)").run(
      guildId, patch.welcomeChannel ?? "général", patch.welcomeMessage ?? "Bienvenue {member} sur le serveur ! 🎉"
    );
  }
}
export function createGiveawayRow(d: { guildId: string; channelId: string; prize: string; hostId: string; endsAt: Date }): number {
  return db.prepare("INSERT INTO giveaways (guild_id, channel_id, prize, host_id, ends_at) VALUES (?, ?, ?, ?, ?)")
    .run(d.guildId, d.channelId, d.prize, d.hostId, d.endsAt.toISOString()).lastInsertRowid as number;
}
export function setGiveawayMessageId(id: number, messageId: string) { db.prepare("UPDATE giveaways SET message_id = ? WHERE id = ?").run(messageId, id); }
export function getGiveaway(id: number) { return db.prepare("SELECT * FROM giveaways WHERE id = ?").get(id) as GiveawayRow | undefined; }
export function getActiveGiveaways(): GiveawayRow[] { return db.prepare("SELECT * FROM giveaways WHERE ended = 0").all() as GiveawayRow[]; }
export function endGiveawayRow(id: number, winnerId: string | null) { db.prepare("UPDATE giveaways SET ended = 1, winner_id = ? WHERE id = ?").run(winnerId, id); }
export function updateGiveawayWinner(id: number, winnerId: string | null) { db.prepare("UPDATE giveaways SET winner_id = ? WHERE id = ?").run(winnerId, id); }
export function getLastEndedGiveaway(guildId: string): GiveawayRow | undefined {
  return db.prepare("SELECT * FROM giveaways WHERE guild_id = ? AND ended = 1 ORDER BY ends_at DESC LIMIT 1").get(guildId) as GiveawayRow | undefined;
}
export function getParticipants(giveawayId: number): { user_id: string }[] { return db.prepare("SELECT * FROM giveaway_participants WHERE giveaway_id = ?").all(giveawayId) as { user_id: string }[]; }
export function getParticipantsExcluding(giveawayId: number, excludeUserId: string): { user_id: string }[] {
  return db.prepare("SELECT * FROM giveaway_participants WHERE giveaway_id = ? AND user_id != ?").all(giveawayId, excludeUserId) as { user_id: string }[];
}
export function isParticipating(giveawayId: number, userId: string): boolean { return !!db.prepare("SELECT 1 FROM giveaway_participants WHERE giveaway_id = ? AND user_id = ?").get(giveawayId, userId); }
export function addParticipant(giveawayId: number, userId: string) { db.prepare("INSERT OR IGNORE INTO giveaway_participants (giveaway_id, user_id) VALUES (?, ?)").run(giveawayId, userId); }
export function removeParticipant(giveawayId: number, userId: string) { db.prepare("DELETE FROM giveaway_participants WHERE giveaway_id = ? AND user_id = ?").run(giveawayId, userId); }
