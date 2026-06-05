import * as dotenv from "dotenv";
dotenv.config();
import http from "http";
import { startBot, isBotAlive } from "./bot";

const PORT = parseInt(process.env["PORT"] ?? "3000", 10);

const STATUS_HTML = (alive: boolean) => `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="refresh" content="30" />
  <title>MnonBot — Status</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Segoe UI', system-ui, sans-serif;
      background: ${alive ? "#0d1117" : "#1a0a0a"};
      color: #fff;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      gap: 24px;
    }
    .orb {
      width: 120px; height: 120px; border-radius: 50%;
      background: ${alive ? "#43b581" : "#f04747"};
      box-shadow: 0 0 60px 20px ${alive ? "#43b58144" : "#f0474744"};
      animation: pulse 2s ease-in-out infinite;
    }
    @keyframes pulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.08)} }
    h1 { font-size: clamp(2.5rem,8vw,5rem); font-weight: 800; color: ${alive ? "#43b581" : "#f04747"}; }
    p { font-size: 1.1rem; color: #8b949e; }
    .badge {
      display: inline-flex; align-items: center; gap: 8px;
      background: ${alive ? "#43b58118" : "#f0474718"};
      border: 1px solid ${alive ? "#43b58144" : "#f0474744"};
      color: ${alive ? "#43b581" : "#f04747"};
      padding: 8px 20px; border-radius: 999px; font-size: .9rem; font-weight: 600;
    }
    .dot { width:8px; height:8px; border-radius:50%; background:currentColor; animation:blink 1.2s ease-in-out infinite; }
    @keyframes blink { 0%,100%{opacity:1} 50%{opacity:.2} }
  </style>
</head>
<body>
  <div class="orb"></div>
  <h1>${alive ? "I'm alive 🟢" : "I'm dead 💀"}</h1>
  <div class="badge"><span class="dot"></span>${alive ? "MnonBot est en ligne" : "MnonBot est hors ligne"}</div>
  <p>Actualisation automatique toutes les 30 secondes</p>
</body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === "/status") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ alive: isBotAlive() }));
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(STATUS_HTML(isBotAlive()));
});

server.listen(PORT, () => {
  console.log(`[Server] Site de statut sur http://localhost:${PORT}`);
});

startBot();
