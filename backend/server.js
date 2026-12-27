// backend/server.js
const express = require('express');
const cors = require('cors');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

const PORT = process.env.PORT || 10000;
const BOT_TOKEN = process.env.BOT_TOKEN;
const RENDER_URL = process.env.RENDER_EXTERNAL_URL || 'https://phoneadmin2.onrender.com';

// ================== STATE ==================
const devices = new Map();   // deviceId -> { deviceId, model, android, token, lastSeen, online }
const commands = new Map();  // deviceId -> [ { id, command, args, createdAt } ]
const results = new Map();   // deviceId -> [ { id, result, createdAt } ]

let bot = null;
let botReady = false;

// ================== HELPERS ==================
function now() {
  return Date.now();
}

function makeToken() {
  return 'tok_' + Math.random().toString(36).slice(2) + now().toString(36);
}

function findDeviceByToken(token) {
  if (!token) return null;
  for (const d of devices.values()) {
    if (d.token === token) return d;
  }
  return null;
}

// ================== HEALTH ==================
app.get('/health', (req, res) => {
  res.status(200).json({
    ok: true,
    bot: botReady ? 'running' : 'starting',
    devices: devices.size,
    ts: now()
  });
});

app.get('/', (req, res) => {
  res.json({ ok: true, service: 'PhoneAdmin2', ts: now() });
});

// ================== PAIR ==================
app.post('/api/pair', (req, res) => {
  try {
    const { model, android, deviceId } = req.body || {};
    const id = deviceId && String(deviceId).trim()
      ? String(deviceId).trim()
      : 'dev_' + now() + '_' + Math.random().toString(36).slice(2, 8);
    const token = makeToken();

    const existing = devices.get(id);
    devices.set(id, {
      deviceId: id,
      model: model || 'unknown',
      android: android || 'unknown',
      token,
      lastSeen: now(),
      online: true,
      createdAt: existing ? existing.createdAt : now()
    });

    console.log(`Pairing: ${id} ${model || ''} ${android || ''}`);

    res.json({ ok: true, deviceId: id, token });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ================== POLL ==================
app.get('/api/poll', (req, res) => {
  const auth = req.headers['authorization'] || '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  const dev = findDeviceByToken(token);

  if (!dev) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }

  dev.lastSeen = now();
  dev.online = true;

  const queue = commands.get(dev.deviceId) || [];
  const next = queue.shift() || null;
  if (queue.length) commands.set(dev.deviceId, queue);
  else commands.delete(dev.deviceId);

  if (!next) {
    return res.json({ ok: true, command: '' });
  }
  res.json({ ok: true, command: next.command, args: next.args || {} });
});

// ================== REPORT ==================
app.post('/api/report', (req, res) => {
  try {
    const { token, result } = req.body || {};
    const dev = findDeviceByToken(token);
    if (!dev) {
      return res.status(401).json({ ok: false, error: 'unauthorized' });
    }
    dev.lastSeen = now();

    const list = results.get(dev.deviceId) || [];
    list.push({ result: String(result || ''), createdAt: now() });
    if (list.length > 100) list.shift();
    results.set(dev.deviceId, list);

    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ================== DEVICE LIST ==================
app.get('/api/devices', (req, res) => {
  const list = [];
  for (const d of devices.values()) {
    list.push({
      deviceId: d.deviceId,
      model: d.model,
      android: d.android,
      online: d.online && (now() - d.lastSeen < 120000),
      lastSeen: d.lastSeen
    });
  }
  res.json({ ok: true, devices: list });
});

// ================== SEND COMMAND (bot/admin) ==================
app.post('/api/command', (req, res) => {
  try {
    const { deviceId, command, args } = req.body || {};
    const dev = devices.get(String(deviceId));
    if (!dev) {
      return res.status(404).json({ ok: false, error: 'device not found' });
    }
    const queue = commands.get(dev.deviceId) || [];
    queue.push({ command: String(command || ''), args: args || {}, createdAt: now() });
    commands.set(dev.deviceId, queue);
    res.json({ ok: true, queued: queue.length });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get('/api/results/:deviceId', (req, res) => {
  const id = req.params.deviceId;
  res.json({ ok: true, results: results.get(id) || [] });
});

// ================== BOT ==================
function registerHandlers(b) {
  b.onText(/\/start/, (msg) => {
    b.sendMessage(msg.chat.id, 'PhoneAdmin bot faol. Buyruqlar: /devices — qurilmalar ro\'yxati.');
  });

  b.onText(/\/devices/, (msg) => {
    const list = Array.from(devices.values());
    if (!list.length) {
      return b.sendMessage(msg.chat.id, 'Hozircha qurilma ulanmagan.');
    }
    const text = list.map(d =>
      `• ${d.deviceId} — ${d.model} (Android ${d.android}) ${now() - d.lastSeen < 120000 ? '🟢' : '⚪'}`
    ).join('\n');
    b.sendMessage(msg.chat.id, 'Qurilmalar:\n' + text);
  });

  b.onText(/^\/cmd\s+(\S+)\s+(\S+)(?:\s+(.*))?$/, (msg, match) => {
    const deviceId = match[1];
    const command = match[2];
    const raw = match[3] || '';
    const args = raw ? { raw } : {};
    const dev = devices.get(deviceId);
    if (!dev) {
      return b.sendMessage(msg.chat.id, 'Qurilma topilmadi: ' + deviceId);
    }
    const queue = commands.get(deviceId) || [];
    queue.push({ command, args, createdAt: now() });
    commands.set(deviceId, queue);
    b.sendMessage(msg.chat.id, `Buyruq navbatga qo'yildi: /${command} → ${deviceId}`);
  });

  b.on('polling_error', (err) => {
    console.error('Polling xato:', err.code || err.message);
  });
}

async function startBot() {
  if (!BOT_TOKEN) {
    console.error('BOT_TOKEN env yo\'q');
    return;
  }

  while (true) {
    try {
      console.log('Bot ishga tushmoqda...');
      bot = new TelegramBot(BOT_TOKEN, {
        polling: {
          interval: 2000,
          autoStart: true,
          params: { timeout: 30 }
        },
        request: { timeout: 45000 }
      });

      const me = await bot.getMe();
      console.log('Bot tayyor:', me.username);
      botReady = true;

      registerHandlers(bot);
      await new Promise(() => {});
    } catch (err) {
      botReady = false;
      console.error('Bot start xato:', err.code || err.message);
      if (bot) {
        try { await bot.stopPolling(); } catch (_) {}
        bot = null;
      }
    }
    console.log('5 soniyadan keyin qayta urinish...');
    await new Promise(r => setTimeout(r, 5000));
  }
}

// ================== KEEP-ALIVE ==================
setInterval(() => {
  const https = require('https');
  https.get(RENDER_URL + '/health', (res) => {
    console.log('Keep-alive:', res.statusCode);
  }).on('error', (e) => {
    console.error('Keep-alive xato:', e.message);
  });
}, 4 * 60 * 1000);

// ================== LISTEN ==================
app.listen(PORT, '0.0.0.0', () => {
  console.log('PhoneAdmin backend ishlayapti: ' + PORT);
  setImmediate(() => startBot());
});
