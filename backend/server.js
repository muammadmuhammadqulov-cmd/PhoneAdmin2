
const express = require("express");
const path = require("path");
const { Telegraf } = require("telegraf");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "web")));

app.get("/api/status", (req, res) => {
  res.json({
    status: "online",
    service: "PhoneAdmin",
    device: "not_connected"
  });
});

const commands = [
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
  "/screenshot — Ruxsat bilan skrinshot",
  "/screen — Ekran uzatishni boshlash",
  "/stop_screen — Ekran uzatishni to'xtatish",
  "",
  "📷 KAMERA VA MIKROFON",
  "/backcam — Orqa kamera",
  "/frontcam — Old kamera",
  "/livevideo — Jonli video",
  "/record — Audio yozish",
  "/stop_record — Yozishni to'xtatish",
  "",
  "📍 JOYLASHUV",
  "/location — Joylashuv",
  "/stop_location — Joylashuvni to'xtatish",
  "",
  "📦 ILOVALAR",
  "/block — Ilovani bloklash",
  "/unblock — Blokdan chiqarish",
  "/appinfo — Ilova ma'lumoti",
  "/launch — Ilovani ochish",
  "",
  "📁 FAYLLAR",
  "/files — Tanlangan fayllar",
  "/upload — Fayl yuborish",
  "/download — Fayl yuklash",
  "/photos — Tanlangan rasmlar",
  "/videos — Tanlangan videolar",
  "",
  "📨 SMS VA ALOQA",
  "/sms — SMS",
  "/contacts — Kontaktlar",
  "/calls — Qo'ng'iroqlar tarixi",
  "/notifications — Bildirishnomalar",
  "",
  "📊 FAOLIYAT",
  "/activity — Umumiy foydalanish statistikasi",
  "/usage — Ilovalardan foydalanish vaqti",
  "",
  "⚙️ /help — Yordam"
];

if (process.env.BOT_TOKEN && process.env.ADMIN_CHAT_ID) {
  const bot = new Telegraf(process.env.BOT_TOKEN);

  const isAdmin = (ctx) =>
    String(ctx.from?.id) === String(process.env.ADMIN_CHAT_ID);

  bot.use(async (ctx, next) => {
    if (!isAdmin(ctx)) {
      if (ctx.chat) await ctx.reply("Ruxsat yo'q.");
      return;
    }
    return next();
  });

  bot.start((ctx) =>
    ctx.reply("PhoneAdmin ishga tushdi.\n/help — Buyruqlar ro'yxati")
  );

  bot.help((ctx) => ctx.reply(commands.join("\n")));

  bot.command("status", (ctx) =>
    ctx.reply("Server: ONLINE\nAndroid: ulanmagan")
  );

  bot.catch((err) => console.error("Bot xatosi:", err));

  bot.launch().catch(console.error);

  process.once("SIGINT", () => bot.stop("SIGINT"));
  process.once("SIGTERM", () => bot.stop("SIGTERM"));
}

app.listen(PORT, "0.0.0.0", () => {
  console.log("PhoneAdmin ishlayapti");
});
