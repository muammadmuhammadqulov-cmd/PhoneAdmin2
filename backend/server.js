const express = require("express");
const path = require("path");
const fs = require("fs");
const { Telegraf } = require("telegraf");

const app = express();
app.use(express.json({ limit: "50mb" }));
app.use(express.static(path.join(__dirname, "web")));

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data.json");

// ---------- Doimiy saqlash ----------
let db = { devices: {}, queues: {}, results: {} };

function loadDb() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      db = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      if (!db.devices) db.devices = {};
      if (!db.queues) db.queues = {};
      if (!db.results) db.results = {};
    }
  } catch (e) {
    console.error("DB yuklash xatosi:", e.message);
  }
}

function saveDb() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
  } catch (e) {
    console.error("DB saqlash xatosi:", e.message);
  }
}

loadDb();

// ---------- Pairing ----------
app.post("/api/pair", (req, res) => {
  const { model, android, deviceId } = req.body;
  const id = deviceId || `dev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const token = `tok_${Math.random().toString(36).slice(2)}_${Date.now()}`;

  db.devices[id] = {
    id,
    token,
    model: model || "Unknown",
    android: android || "Unknown",
    lastSeen: Date.now(),
    online: true,
  };

  saveDb();
  console.log("Pairing:", id, db.devices[id].model);
  res.json({ ok: true, deviceId: id, token });
});

// ---------- Qurilmalar ----------
app.get("/api/devices", (req, res) => {
  const devices = Object.values(db.devices).map((d) => ({
    ...d,
    online: Date.now() - d.lastSeen < 60000,
  }));
  res.json({ ok: true, devices });
});

// ---------- Buyruq navbatga ----------
app.post("/api/command", (req, res) => {
  const { deviceId, command, args } = req.body;
  if (!deviceId || !command) {
    return res.status(400).json({ ok: false, error: "deviceId va command kerak" });
  }
  if (!db.devices[deviceId]) {
    return res.status(404).json({ ok: false, error: "Qurilma topilmadi" });
  }
  if (!db.queues[deviceId]) db.queues[deviceId] = [];
  const cmdId = `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  db.queues[deviceId].push({
    id: cmdId,
    command,
    args: args || {},
    ts: Date.now(),
  });
  saveDb();
  res.json({ ok: true, commandId: cmdId });
});

// ---------- Android poll ----------
app.get("/api/poll/:deviceId", (req, res) => {
  const { deviceId } = req.params;
  const token = req.headers["x-device-token"];
  const dev = db.devices[deviceId];
  if (!dev || dev.token !== token) {
    return res.status(401).json({ ok: false, error: "Token noto‘g‘ri" });
  }
  dev.lastSeen = Date.now();
  dev.online = true;
  const queue = db.queues[deviceId] || [];
  const next = queue.shift() || null;
  saveDb();
  res.json({ ok: true, command: next });
});

// ---------- Android natija ----------
app.post("/api/result", (req, res) => {
  const { deviceId, commandId, result, error } = req.body;
  const token = req.headers["x-device-token"];
  const dev = db.devices[deviceId];
  if (!dev || dev.token !== token) {
    return res.status(401).json({ ok: false, error: "Token noto‘g‘ri" });
  }
  if (!db.results[deviceId]) db.results[deviceId] = [];
  db.results[deviceId].push({
    commandId,
    result: result || null,
    error: error || null,
    ts: Date.now(),
  });
  if (db.results[deviceId].length > 50) {
    db.results[deviceId] = db.results[deviceId].slice(-50);
  }
  saveDb();
  res.json({ ok: true });
});

// ---------- Sayt uchun natijalarni olish ----------
app.get("/api/results/:deviceId", (req, res) => {
  const { deviceId } = req.params;
  if (!db.devices[deviceId]) {
    return res.status(404).json({ ok: false, error: "Qurilma topilmadi" });
  }
  res.json({ ok: true, results: db.results[deviceId] || [] });
});

// ---------- Buyruqlar ro‘yxati ----------
const commandsList = [
  "📱 TELEFON MA'LUMOTLARI",
  "/status — Telefon holati",
  "/battery — Batareya",
  "/device — Qurilma ma'lumotlari",
  "/storage — Xotira",
  "/network — Internet",
  "/wifi — Wi-Fi",
  "/apps — Ilovalar",
  "",
  "🖥 EKRAN",
  "/screenshot — Skrinshot",
  "/screen — Ekran uzatishni boshlash",
  "/stop_screen — Ekran uzatishni to‘xtatish",
  "",
  "📷 KAMERA VA MIKROFON",
  "/backcam — Orqa kamera",
  "/frontcam — Old kamera",
  "/livevideo — Jonli video (3 kadr)",
  "/record — Audio yozish",
  "/stop_record — Yozishni to‘xtatish",
  "",
  "📍 JOYLASHUV",
  "/location — Joylashuv",
  "/stop_location — Joylashuvni to‘xtatish",
  "",
  "📦 ILOVALAR",
  "/block <pkg> — Bloklash (Device Owner)",
  "/unblock <pkg> — Blokdan chiqarish",
  "/appinfo <pkg> — Ilova ma'lumoti",
  "/launch <pkg> — Ilovani ochish",
  "",
  "📁 FAYLLAR",
  "/files [dir] — Fayllar ro‘yxati",
  "/download <url> — Fayl yuklash",
  "/photos — Rasmlar",
  "/videos — Videolar",
  "",
  "💬 SMS VA ALOQA",
  "/sms — SMS",
  "/contacts — Kontaktlar",
  "/calls — Qo‘ng‘iroqlar tarixi",
  "/notifications — Bildirishnomalar",
  "",
  "📊 FAOLIYAT",
  "/activity — RAM/CPU",
  "/usage — Foydalanish vaqti",
  "",
  "⚙️ /help — Yordam",
];

// ---------- Telegram bot ----------
if (process.env.BOT_TOKEN && process.env.ADMIN_CHAT_ID) {
  const bot = new Telegraf(process.env.BOT_TOKEN);
  const isAdmin = (ctx) => String(ctx.from?.id) === String(process.env.ADMIN_CHAT_ID);

  bot.use(async (ctx, next) => {
    if (!isAdmin(ctx)) {
      if (ctx.chat) await ctx.reply("Ruxsat yo‘q.");
      return;
    }
    return next();
  });

  bot.start((ctx) =>
    ctx.reply("PhoneAdmin ishga tushdi.\n/devices — ulangan qurilmalar\n/help — buyruqlar")
  );

  bot.help((ctx) => ctx.reply(commandsList.join("\n")));

  bot.command("devices", async (ctx) => {
    const devices = Object.values(db.devices);
    if (devices.length === 0) return ctx.reply("Qurilma yo‘q. Android ilovani oching.");
    const lines = devices.map((d, i) => {
      const on = Date.now() - d.lastSeen < 60000 ? "🟢 online" : "🔴 offline";
      return `${i + 1}. ${d.model} (Android ${d.android}) — ${on}\nID: ${d.id}`;
    });
    ctx.reply("Qurilmalar:\n" + lines.join("\n"));
  });

  const supported = [
    "status", "battery", "device", "storage", "network", "wifi", "apps",
    "screenshot", "screen", "stop_screen",
    "backcam", "frontcam", "livevideo", "record", "stop_record",
    "location", "stop_location",
    "block", "unblock", "appinfo", "launch",
    "files", "download", "photos", "videos",
    "sms", "contacts", "calls", "notifications",
    "activity", "usage",
  ];

  for (const cmd of supported) {
    bot.command(cmd, async (ctx) => {
      const device = Object.values(db.devices).find((d) => Date.now() - d.lastSeen < 120000);
      if (!device) return ctx.reply("Faol qurilma yo‘q. Android ilovani oching.");

      const rawArgs = ctx.message.text.split(" ").slice(1).join(" ").trim();
      if (!db.queues[device.id]) db.queues[device.id] = [];
      db.queues[device.id].push({
        id: `cmd_${Date.now()}`,
        command: cmd,
        args: { raw: rawArgs },
        ts: Date.now(),
      });
      saveDb();

      await ctx.reply(`⏳ /${cmd} → ${device.model} qurilmasiga yuborildi`);

      const start = Date.now();
      const checkResult = setInterval(async () => {
        const results = db.results[device.id] || [];
        const match = results.find((r) => r.ts > start && r.result);
        if (match) {
          clearInterval(checkResult);
          const r = String(match.result);
          try {
            if (r.startsWith("IMG:")) {
              await ctx.replyWithPhoto({
                source: Buffer.from(r.slice(4), "base64"),
                filename: "screen.jpg",
              });
            } else if (r.startsWith("IMG_MULTI:")) {
              const items = JSON.parse(r.slice(10));
              const media = items.map((b, i) => ({
                type: "photo",
                media: { source: Buffer.from(b, "base64"), filename: `frame${i}.jpg` },
              }));
              await ctx.replyWithMediaGroup(media);
            } else if (r.startsWith("AUD:")) {
              const rest = r.slice(4);
              const sep = rest.indexOf("|");
              const b64 = sep > 0 ? rest.slice(0, sep) : rest;
              const name = sep > 0 ? rest.slice(sep + 1) : "record.m4a";
              await ctx.replyWithAudio({ source: Buffer.from(b64, "base64"), filename: name });
            } else {
              await ctx.reply(`✅ /${cmd}:\n${r.slice(0, 4000)}`);
            }
          } catch (e) {
            await ctx.reply(`Yuborishda xato: ${e.message}`);
          }
        } else if (Date.now() - start > 20000) {
          clearInterval(checkResult);
          await ctx.reply(`⚠️ /${cmd} — 20s ichida javob kelmadi`);
        }
      }, 1500);
    });
  }

  bot.catch((err) => console.error("Bot xatosi:", err));
  bot.launch().catch(console.error);

  process.once("SIGINT", () => bot.stop("SIGINT"));
  process.once("SIGTERM", () => bot.stop("SIGTERM"));
}

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "web", "index.html")));

app.listen(PORT, "0.0.0.0", () => {
  console.log("PhoneAdmin backend ishlayapti:", PORT);
});
