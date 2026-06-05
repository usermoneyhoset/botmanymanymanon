import {
  Client, GatewayIntentBits, Events, REST, Routes,
  SlashCommandBuilder, PermissionFlagsBits, ChannelType,
  EmbedBuilder,
  type TextChannel, type ChatInputCommandInteraction, type Message,
} from "discord.js";
import { getGuildSettings, upsertGuildSettings } from "./db";
import { parseDuration, createGiveaway, endGiveaway, handleParticipation, rerollGiveaway, restoreGiveaways } from "./giveaway";

let _alive = false;
export function isBotAlive(): boolean { return _alive; }

// ─── Slash commands ──────────────────────────────────────────────────────────

const setwelcomeCmd = new SlashCommandBuilder()
  .setName("setwelcome").setDescription("Configure le message de bienvenue")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addChannelOption((o) => o.setName("channel").setDescription("Salon de bienvenue").addChannelTypes(ChannelType.GuildText).setRequired(false))
  .addStringOption((o) => o.setName("message").setDescription("Message — {member} = mention").setMinLength(1).setMaxLength(1800).setRequired(false));

const hackCmd = new SlashCommandBuilder()
  .setName("hack").setDescription("🔓 Hack un membre (pour rire)")
  .addUserOption((o) => o.setName("cible").setDescription("La victime").setRequired(true));

const doroCmd = new SlashCommandBuilder()
  .setName("doro").setDescription("💕 Compatibilité amoureuse entre deux personnes")
  .addUserOption((o) => o.setName("personne1").setDescription("Première personne").setRequired(true))
  .addUserOption((o) => o.setName("personne2").setDescription("Deuxième personne").setRequired(true));

// ─── manon pp / manon banner ─────────────────────────────────────────────────

async function handleManonPp(message: Message): Promise<void> {
  let target = message.mentions.users.first();
  if (!target && message.reference?.messageId) {
    const ref = await message.channel.messages.fetch(message.reference.messageId).catch(() => null);
    target = ref?.author;
  }
  if (!target) target = message.author;
  const member = message.guild ? await message.guild.members.fetch(target.id).catch(() => null) : null;
  const avatarUrl = member?.displayAvatarURL({ size: 4096, extension: "png" }) ?? target.displayAvatarURL({ size: 4096, extension: "png" });
  await message.reply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setAuthor({ name: `Photo de profil de ${target.username}`, iconURL: avatarUrl }).setImage(avatarUrl).setFooter({ text: `ID: ${target.id}` })] });
}

async function handleManonBanner(message: Message): Promise<void> {
  let target = message.mentions.users.first();
  if (!target && message.reference?.messageId) {
    const ref = await message.channel.messages.fetch(message.reference.messageId).catch(() => null);
    target = ref?.author;
  }
  if (!target) target = message.author;
  const fetched = await target.fetch(true).catch(() => null);
  const bannerUrl = fetched?.bannerURL({ size: 4096, extension: "png" }) ?? null;
  if (!bannerUrl) { await message.reply(`😔 **${target.username}** n'a pas de bannière de profil.`); return; }
  await message.reply({ embeds: [new EmbedBuilder().setColor(0x5865f2).setAuthor({ name: `Bannière de ${target.username}`, iconURL: target.displayAvatarURL() }).setImage(bannerUrl).setFooter({ text: `ID: ${target.id}` })] });
}

// ─── Fausse IA ───────────────────────────────────────────────────────────────

const AI_RULES: Array<{ pattern: RegExp; responses: string[] }> = [
  { pattern: /\b(bonjour|salut|coucou|hello|bonsoir|hey)\b/i, responses: ["Salut ! Comment je peux t'aider ? 😊", "Hey ! Qu'est-ce que je peux faire pour toi ?", "Bonjour ! Je suis là pour t'aider.", "Coucou ! Une question pour moi ?"] },
  { pattern: /\b(comment tu vas|ça va|tu vas bien|comment vas.tu)\b/i, responses: ["Je vais très bien, merci ! Et toi ? 😄", "Mes processeurs tournent à plein régime, tout va bien !", "Impeccable ! Je traite des millions de données par seconde. Et toi ?"] },
  { pattern: /\b(tu es (une? )?ia|t.es (une? )?ia|tu es (un )?bot|t.es (un )?bot)\b/i, responses: ["Moi, une IA ? Allons donc... Je suis juste quelqu'un de très rapide à répondre 😏", "Non non, je suis humain. Je tape juste très vite.", "IA ? Je ne sais pas de quoi tu parles. Je suis tout à fait réel.", "Pfff, une IA... J'ai des sentiments tu sais 😤"] },
  { pattern: /\b(aide|help|que (sais|peux|fais).tu|commandes?)\b/i, responses: ["Je peux faire plein de choses !\n• `/hack @user` — hack pour rire\n• `/doro @p1 @p2` — compatibilité\n• `manon pp @user` — photo de profil\n• `manon banner @user` — bannière\n• `+gw <durée> <prix>` — giveaway"] },
  { pattern: /\b(blague|joke|raconte.moi|fais.moi rire)\b/i, responses: ["Pourquoi les plongeurs plongent-ils toujours en arrière ? Parce que sinon ils tomberaient dans le bateau ! 😂", "Un homme entre dans une bibliothèque : « Vous avez des livres sur la paranoïa ? » La bibliothécaire : « Ils sont juste derrière vous. »", "Comment appelle-t-on un chat tombé dans un pot de peinture le jour de Noël ? Un chat-peint de Noël 🎄"] },
  { pattern: /\b(merci|thanks|thx|ty)\b/i, responses: ["Avec plaisir ! 😊", "De rien, c'est pour ça que je suis là !", "C'est toujours un plaisir d'aider !"] },
  { pattern: /\b(tu (t.appelles?|es)|c.est quoi ton (nom|prénom))\b/i, responses: ["Je m'appelle MnonBot ! Enfin... c'est mon nom de scène. 😄", "MnonBot, à ton service !"] },
];
const AI_FALLBACKS = [
  "Intéressant... je vais y réfléchir. 🤔",
  "Je ne suis pas sûr de comprendre mais je fais semblant que oui.",
  "Hmm, bonne question ! Je traite ça... en cours... traitement... voilà : je n'ai aucune idée.",
  "Fascinant. Continue, je t'écoute.",
  "Ma réponse à ça est... compliquée. Demande-moi autre chose !",
  "Je comprends totalement ce que tu veux dire. (Je comprends pas du tout.)",
  "D'après mes calculs : 42. Est-ce que ça répond à ta question ?",
  "Laisse-moi analyser... analyse en cours... 0%... 0%... 100% ! Bref, je sais pas.",
];

function getAiResponse(content: string): string {
  if (/\b(heure|il est quelle heure|quelle heure)\b/i.test(content)) {
    const now = new Date();
    return `Il est ${now.getHours()}h${String(now.getMinutes()).padStart(2, "0")} ! ⏰`;
  }
  for (const rule of AI_RULES) {
    if (rule.pattern.test(content) && rule.responses.length > 0)
      return rule.responses[Math.floor(Math.random() * rule.responses.length)]!;
  }
  return AI_FALLBACKS[Math.floor(Math.random() * AI_FALLBACKS.length)]!;
}

// ─── /hack ───────────────────────────────────────────────────────────────────

const FAKE_IPS = ["192.168.1.42", "10.0.0.7", "172.16.254.1", "185.220.101.34", "91.108.4.1"];
const FAKE_PASSWORDS = ["p@ssw0rd123", "azerty2024!", "qwerty#007", "hunter2!!", "motdepasse99"];
const FAKE_COOKIES = ["eyJhbGciOiJIUzI1NiJ9.abc123", "sess_xK9mP2qL8vN4", "tok_7fGhJ3rT5yU1"];
const FAKE_EMAILS = ["contact@gmail.com", "perso@hotmail.fr", "pro@outlook.com"];
const FAKE_CARDS = ["4532 •••• •••• 7821", "5412 •••• •••• 3390", "3714 •••• ••••• 1003"];
const HACK_STEPS = ["🔍 Scan des ports ouverts...", "🧩 Injection SQL en cours...", "🔐 Bypass 2FA...", "📡 Interception des cookies...", "💾 Extraction de la base de données...", "📧 Récupération des emails...", "💳 Scan des infos bancaires...", "🏁 Compilation des données..."];
function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)] as T; }

async function handleHack(interaction: ChatInputCommandInteraction): Promise<void> {
  const target = interaction.options.getUser("cible", true);
  if (target.id === interaction.user.id) { await interaction.reply({ content: "❌ Tu ne peux pas te hacker toi-même... ou si ?", ephemeral: true }); return; }
  await interaction.deferReply();
  const steps = [...HACK_STEPS].sort(() => Math.random() - 0.5).slice(0, 5);
  let progress = "";
  for (const step of steps) {
    progress += `${step}\n`;
    await interaction.editReply(`\`\`\`ansi\n[2;31m[HACK EN COURS][0m [2;33m${target.username}[0m\n\n${progress}\`\`\``);
    await new Promise((r) => setTimeout(r, 1200));
  }
  const fakeData = [`[2;32m✅ HACK RÉUSSI[0m`, ``, `[2;33m🎯 Cible :[0m ${target.username}`, `[2;33m📍 IP :[0m ${pick(FAKE_IPS)}`, `[2;33m📧 Email :[0m ${pick(FAKE_EMAILS)}`, `[2;33m🔑 Mot de passe :[0m ${pick(FAKE_PASSWORDS)}`, `[2;33m🍪 Cookie :[0m ${pick(FAKE_COOKIES)}`, `[2;33m💳 Carte bancaire :[0m ${pick(FAKE_CARDS)}`, `[2;33m📱 OS :[0m ${Math.random() > 0.5 ? "Windows 11" : "Android 14"}`, ``, `[2;31m📨 Données envoyées en MP...[0m`].join("\n");
  await interaction.editReply(`\`\`\`ansi\n${fakeData}\n\`\`\`\n> Les informations de **${target.username}** vous ont été envoyées en MP 📬`);
}

// ─── /doro ───────────────────────────────────────────────────────────────────

const DORO_MSGS: Record<string, string> = {
  perfect: "💍 C'est l'amour absolu ! Mariez-vous MAINTENANT.",
  high: "💕 Très bonne compatibilité ! Il y a clairement quelque chose entre vous.",
  medium: "🤔 Mouais... Ça peut marcher avec de la bonne volonté.",
  low: "😬 L'amour trouve toujours un chemin... ou pas.",
  zero: "💀 Compatibilité nulle. C'est un signe du destin (mauvais).",
};
async function handleDoro(interaction: ChatInputCommandInteraction): Promise<void> {
  const p1 = interaction.options.getUser("personne1", true);
  const p2 = interaction.options.getUser("personne2", true);
  const percent = (p1.id.charCodeAt(0) + p2.id.charCodeAt(0) + Date.now()) % 101;
  const msg = percent >= 90 ? DORO_MSGS["perfect"]! : percent >= 65 ? DORO_MSGS["high"]! : percent >= 40 ? DORO_MSGS["medium"]! : percent > 0 ? DORO_MSGS["low"]! : DORO_MSGS["zero"]!;
  const bar = "█".repeat(Math.round(percent / 10)) + "░".repeat(10 - Math.round(percent / 10));
  const hearts = percent >= 70 ? "❤️❤️❤️" : percent >= 40 ? "❤️❤️🖤" : "❤️🖤🖤";
  await interaction.reply(`💘 **Test de compatibilité**\n\n${p1} ❤️ ${p2}\n\n\`[${bar}] ${percent}%\` ${hearts}\n\n${msg}`);
}

// ─── /setwelcome ─────────────────────────────────────────────────────────────

async function handleSetwelcome(interaction: ChatInputCommandInteraction): Promise<void> {
  const guildId = interaction.guildId;
  if (!guildId) { await interaction.reply({ content: "Commande réservée aux serveurs.", ephemeral: true }); return; }
  const channelOption = interaction.options.getChannel("channel");
  const messageOption = interaction.options.getString("message");
  if (!channelOption && !messageOption) {
    const s = getGuildSettings(guildId);
    await interaction.reply({ content: `**Paramètres actuels**\n• Salon : \`${s?.welcome_channel ?? "général"}\`\n• Message : ${s?.welcome_message ?? "Bienvenue {member} sur le serveur ! 🎉"}`, ephemeral: true });
    return;
  }
  const patch: { welcomeChannel?: string; welcomeMessage?: string } = {};
  if (channelOption?.name) patch.welcomeChannel = channelOption.name;
  if (messageOption) patch.welcomeMessage = messageOption;
  upsertGuildSettings(guildId, patch);
  const lines = ["Paramètres mis à jour ✅"];
  if (channelOption) lines.push(`• Salon : \`${channelOption.name}\``);
  if (messageOption) lines.push(`• Message : ${messageOption}`);
  await interaction.reply({ content: lines.join("\n"), ephemeral: true });
}

// ─── Bot start ────────────────────────────────────────────────────────────────

async function registerCommands(token: string, clientId: string): Promise<void> {
  await new REST().setToken(token).put(Routes.applicationCommands(clientId), {
    body: [setwelcomeCmd.toJSON(), hackCmd.toJSON(), doroCmd.toJSON()],
  });
  console.log("[Bot] Slash commands enregistrées");
}

export function startBot(): void {
  const token = process.env["DISCORD_BOT_TOKEN"];
  if (!token) { console.warn("[Bot] DISCORD_BOT_TOKEN manquant — bot non démarré"); return; }
  const defaultChannel = process.env["WELCOME_CHANNEL"] ?? "général";
  const defaultMessage = process.env["WELCOME_MESSAGE"] ?? "Bienvenue {member} sur le serveur ! 🎉";

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  });

  client.once(Events.ClientReady, (ready) => {
    console.log(`[Bot] Connecté : ${ready.user.tag}`);
    _alive = true;
    registerCommands(token, ready.user.id).catch((err) => console.error("[Bot] Erreur commandes:", err));
    restoreGiveaways(client);
  });
  client.on(Events.ShardDisconnect, () => { _alive = false; });
  client.on(Events.ShardReconnecting, () => { _alive = true; });

  client.on(Events.GuildMemberAdd, (member) => {
    const s = getGuildSettings(member.guild.id);
    const channelName = s?.welcome_channel ?? defaultChannel;
    const channel = member.guild.channels.cache.find((ch): ch is TextChannel => ch.name === channelName && ch.isTextBased());
    if (!channel) { console.warn(`[Bot] Salon "${channelName}" introuvable`); return; }
    channel.send((s?.welcome_message ?? defaultMessage).replace("{member}", `${member}`)).catch((err) => console.error("[Bot] Erreur bienvenue:", err));
  });

  client.on(Events.MessageCreate, (message) => {
    if (message.author.bot || !message.guild) return;
    const lower = message.content.toLowerCase().trim();

    if (lower.startsWith("manon pp")) { handleManonPp(message).catch(() => undefined); return; }
    if (lower.startsWith("manon banner")) { handleManonBanner(message).catch(() => undefined); return; }

    if (client.user && message.mentions.has(client.user) && !message.mentions.everyone) {
      const content = message.content.replace(/<@!?\d+>/g, "").trim();
      message.reply(getAiResponse(content || "")).catch(() => undefined);
      return;
    }

    if (!message.content.startsWith("+gw")) return;
    if (message.author.id !== message.guild.ownerId) { message.reply("❌ Seul le propriétaire du serveur peut utiliser cette commande.").catch(() => undefined); return; }

    const args = message.content.slice("+gw".length).trim().split(/\s+/);
    const sub = args[0];
    if (sub === "reroll") {
      rerollGiveaway(message.guild.id, client).then((found) => { if (!found) message.reply("❌ Aucun giveaway terminé trouvé.").catch(() => undefined); }).catch(() => undefined);
      return;
    }
    const prize = args.slice(1).join(" ").trim();
    if (!sub || !prize) { message.reply("❌ Usage : `+gw <durée> <prix>` ou `+gw reroll`").catch(() => undefined); return; }
    const durationMs = parseDuration(sub);
    if (!durationMs) { message.reply("❌ Durée invalide. Exemples : `30s`, `5m`, `2h`, `1d`").catch(() => undefined); return; }
    createGiveaway(message.channel as TextChannel, prize, durationMs, message.author.id)
      .then((id) => { setTimeout(() => endGiveaway(id, client).catch(() => undefined), durationMs); })
      .catch(() => message.reply("❌ Erreur création giveaway.").catch(() => undefined));
  });

  client.on(Events.InteractionCreate, (interaction) => {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "setwelcome") handleSetwelcome(interaction).catch(() => undefined);
      else if (interaction.commandName === "hack") handleHack(interaction).catch(() => undefined);
      else if (interaction.commandName === "doro") handleDoro(interaction).catch(() => undefined);
      return;
    }
    if (interaction.isButton() && interaction.customId.startsWith("gw:")) {
      const id = parseInt(interaction.customId.slice(3), 10);
      if (!isNaN(id)) handleParticipation(interaction, id).catch(() => undefined);
    }
  });

  client.login(token).catch((err) => console.error("[Bot] Échec connexion:", err));
}
