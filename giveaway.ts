import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, type Client, type TextChannel, type ButtonInteraction } from "discord.js";
import { createGiveawayRow, setGiveawayMessageId, getGiveaway, getActiveGiveaways, getLastEndedGiveaway, endGiveawayRow, updateGiveawayWinner, getParticipants, getParticipantsExcluding, isParticipating, addParticipant, removeParticipant } from "./db";

export function parseDuration(str: string): number | null {
  const match = str.match(/^(\d+)(s|m|h|d)$/i);
  if (!match || !match[1] || !match[2]) return null;
  const value = parseInt(match[1], 10);
  if (isNaN(value) || value <= 0) return null;
  const multipliers: Record<string, number> = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return value * (multipliers[match[2].toLowerCase()] ?? 0);
}

function buildEmbed(prize: string, hostId: string, endsAt: Date, ended: boolean, winnerId?: string | null): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(ended ? 0x95a5a6 : 0xf1c40f)
    .setTitle(ended ? "🎊 GIVEAWAY TERMINÉ" : "🎉 GIVEAWAY 🎉")
    .addFields({ name: "🎁 Prix", value: prize })
    .addFields({ name: "👑 Organisé par", value: `<@${hostId}>`, inline: true });
  if (ended) {
    embed.addFields({ name: "🏆 Gagnant", value: winnerId ? `<@${winnerId}>` : "Aucun participant", inline: true });
  } else {
    embed.addFields({ name: "⏰ Se termine", value: `<t:${Math.floor(endsAt.getTime() / 1000)}:R>`, inline: true });
    embed.setFooter({ text: "Cliquez sur le bouton pour participer !" });
  }
  return embed;
}
function buildRow(id: number, disabled = false): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId(`gw:${id}`).setLabel("🎉 Participer").setStyle(ButtonStyle.Primary).setDisabled(disabled)
  );
}
export async function createGiveaway(channel: TextChannel, prize: string, durationMs: number, hostId: string): Promise<number> {
  const endsAt = new Date(Date.now() + durationMs);
  const id = createGiveawayRow({ guildId: channel.guild.id, channelId: channel.id, prize, hostId, endsAt });
  const message = await channel.send({ embeds: [buildEmbed(prize, hostId, endsAt, false)], components: [buildRow(id)] });
  setGiveawayMessageId(id, message.id);
  return id;
}
export async function endGiveaway(giveawayId: number, client: Client): Promise<void> {
  const giveaway = getGiveaway(giveawayId);
  if (!giveaway || giveaway.ended) return;
  const participants = getParticipants(giveawayId);
  const winnerEntry = participants.length > 0 ? participants[Math.floor(Math.random() * participants.length)] : null;
  const winnerId = winnerEntry?.user_id ?? null;
  endGiveawayRow(giveawayId, winnerId);
  try {
    const channel = (await client.channels.fetch(giveaway.channel_id)) as TextChannel;
    const endsAt = new Date(giveaway.ends_at);
    if (giveaway.message_id) {
      const msg = await channel.messages.fetch(giveaway.message_id);
      await msg.edit({ embeds: [buildEmbed(giveaway.prize, giveaway.host_id, endsAt, true, winnerId)], components: [buildRow(giveawayId, true)] });
    }
    await channel.send(winnerId ? `🎉 Félicitations <@${winnerId}> ! Tu as gagné **${giveaway.prize}** !` : `Le giveaway pour **${giveaway.prize}** est terminé. Aucun participant. 😔`);
  } catch (err) { console.error(`[Giveaway] Erreur fin #${giveawayId}:`, err); }
}
export async function handleParticipation(interaction: ButtonInteraction, giveawayId: number): Promise<void> {
  const userId = interaction.user.id;
  if (isParticipating(giveawayId, userId)) {
    removeParticipant(giveawayId, userId);
    await interaction.reply({ content: "Vous ne participez plus au giveaway. 😢", ephemeral: true });
  } else {
    addParticipant(giveawayId, userId);
    await interaction.reply({ content: "Vous participez maintenant au giveaway ! 🎉 Bonne chance !", ephemeral: true });
  }
}
export async function rerollGiveaway(guildId: string, client: Client): Promise<boolean> {
  const giveaway = getLastEndedGiveaway(guildId);
  if (!giveaway) return false;
  const pool = giveaway.winner_id ? getParticipantsExcluding(giveaway.id, giveaway.winner_id) : getParticipants(giveaway.id);
  const newWinnerId = pool.length > 0 ? (pool[Math.floor(Math.random() * pool.length)]?.user_id ?? null) : null;
  updateGiveawayWinner(giveaway.id, newWinnerId);
  try {
    const channel = (await client.channels.fetch(giveaway.channel_id)) as TextChannel;
    const endsAt = new Date(giveaway.ends_at);
    if (giveaway.message_id) {
      const msg = await channel.messages.fetch(giveaway.message_id);
      await msg.edit({ embeds: [buildEmbed(giveaway.prize, giveaway.host_id, endsAt, true, newWinnerId)], components: [buildRow(giveaway.id, true)] });
    }
    await channel.send(newWinnerId ? `🔁 Nouveau tirage ! Félicitations <@${newWinnerId}> ! Tu as gagné **${giveaway.prize}** !` : `🔁 Reroll : aucun autre participant. 😔`);
  } catch (err) { console.error(`[Giveaway] Erreur reroll:`, err); }
  return true;
}
export function restoreGiveaways(client: Client): void {
  const active = getActiveGiveaways();
  const now = Date.now();
  for (const giveaway of active) {
    const remaining = new Date(giveaway.ends_at).getTime() - now;
    if (remaining <= 0) endGiveaway(giveaway.id, client).catch(() => undefined);
    else setTimeout(() => endGiveaway(giveaway.id, client).catch(() => undefined), remaining);
  }
}
