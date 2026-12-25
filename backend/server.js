const express = require("express");
const path = require("path");
const { Telegraf } = require("telegraf");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "web")));

app.get("/api/status", (req, res) => {
  res.json({ status: "online", service: "PhoneAdmin" });
});

if (process.env.BOT_TOKEN && process.env.ADMIN_CHAT_ID) {
  const bot = new Telegraf(process.env.BOT_TOKEN);

  const isAdmin = (ctx) =>
    String(ctx.from?.id) === String(process.env.ADMIN_CHAT_ID);

  bot.start((ctx) => {
    if (!isAdmin(ctx)) return ctx.reply("Ruxsat yo‘q.");
    ctx.reply("PhoneAdmin bot ishga tushdi. /help buyrug‘ini yuboring.");
  });

  bot.help((ctx) => {
    if (!isAdmin(ctx)) return ctx.reply("Ruxsat yo‘q.");
    ctx.reply("/status — server holati\n/help — yordam");
  });

  bot.command("status", (ctx) => {
    if (!isAdmin(ctx)) return ctx.reply("Ruxsat yo‘q.");
    ctx.reply("Server: ONLINE ✅");
  });

  bot.launch().catch(console.error);
}

app.listen(PORT, "0.0.0.0", () => {
  console.log("PhoneAdmin ishlayapti");
});
