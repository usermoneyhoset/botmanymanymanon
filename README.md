# MnonBot — Discord Bot Complet

Bot Discord avec messages de bienvenue, giveaways, commandes fun, fausse IA et site de statut.

## Commandes

| Commande | Description | Permission |
|----------|-------------|------------|
| `manon pp @user` | Photo de profil (mention ou réponse) | Tout le monde |
| `manon banner @user` | Bannière de profil | Tout le monde |
| `@MnonBot <message>` | Fausse IA (réponses pré-écrites) | Tout le monde |
| `/hack @user` | Simule un hack (pour rire) | Tout le monde |
| `/doro @p1 @p2` | Compatibilité amoureuse | Tout le monde |
| `+gw 10m iPhone 15` | Créer un giveaway | Owner |
| `+gw reroll` | Nouveau tirage | Owner |
| `/setwelcome` | Config bienvenue | Manage Server |

## Installation

```bash
npm install
npm run build
npm start
```

## Configuration

Copier `.env.example` en `.env` :

```env
DISCORD_BOT_TOKEN=votre_token_ici
PORT=3000
WELCOME_CHANNEL=général
WELCOME_MESSAGE=Bienvenue {member} sur le serveur ! 🎉
```

## Site de statut

Quand le bot tourne, le site est accessible sur `http://localhost:3000` (ou l'URL Railway).
Affiche **"I'm alive 🟢"** ou **"I'm dead 💀"** selon l'état du bot.

## Intents requis (Discord Developer Portal)

- ✅ Server Members Intent
- ✅ Message Content Intent

## Déploiement gratuit sur Railway

1. Mettre le code sur GitHub
2. railway.app → New Project → Deploy from GitHub
3. Ajouter `DISCORD_BOT_TOKEN` dans les variables d'environnement
4. Railway détecte le `Procfile` et lance `node dist/index.js` automatiquement
5. Le site de statut sera accessible sur l'URL Railway fournie
