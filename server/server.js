const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcodeTerminal = require('qrcode-terminal');
const QRCode = require('qrcode');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors({ origin: '*' }));
app.use(express.json());

// -----------------------------------------------------------------------------
// State Management
// -----------------------------------------------------------------------------
let whatsappState = {
  status: 'INITIALIZING', // INITIALIZING | QR_READY | AUTHENTICATING | CONNECTED | DISCONNECTED | ERROR
  qrRaw: null,
  qrDataUrl: null,
  clientInfo: null,
  lastError: null,
};

// -----------------------------------------------------------------------------
// Helper: Normalize Phone Number to International Format
// -----------------------------------------------------------------------------
function normalizePhoneNumber(rawNumber) {
  if (!rawNumber) return null;
  // Remove all non-digits
  let cleaned = rawNumber.toString().replace(/\D/g, '');

  // Handle Pakistan local formats (e.g., 03001234567 -> 923001234567)
  if (cleaned.startsWith('03') && cleaned.length === 11) {
    cleaned = '92' + cleaned.substring(1);
  } else if (cleaned.startsWith('0092')) {
    cleaned = cleaned.substring(2);
  } else if (cleaned.startsWith('3') && cleaned.length === 10) {
    cleaned = '92' + cleaned;
  }

  return cleaned;
}

// -----------------------------------------------------------------------------
// Initialize WhatsApp Web Client (whatsapp-web.js)
// -----------------------------------------------------------------------------
console.log('----------------------------------------------------');
console.log('  School App: WhatsApp & Android SMS Gateway Server ');
console.log('----------------------------------------------------');

const whatsappClient = new Client({
  authStrategy: new LocalAuth({
    dataPath: path.join(__dirname, '.wwebjs_auth'),
  }),
  puppeteer: {
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu',
    ],
  },
});

// Event: QR Code Received for Scanning
whatsappClient.on('qr', async (qr) => {
  whatsappState.status = 'QR_READY';
  whatsappState.qrRaw = qr;
  whatsappState.lastError = null;

  try {
    // Generate base64 Data URL for web dashboard UI
    whatsappState.qrDataUrl = await QRCode.toDataURL(qr);
  } catch (err) {
    console.error('Error generating QR Data URL:', err);
  }

  console.log('\n[WhatsApp] Scan the QR Code below to link your WhatsApp:');
  qrcodeTerminal.generate(qr, { small: true });
});

// Event: Authenticating
whatsappClient.on('authenticating', () => {
  whatsappState.status = 'AUTHENTICATING';
  console.log('[WhatsApp] Authenticating session...');
});

// Event: Authenticated
whatsappClient.on('authenticated', () => {
  whatsappState.status = 'AUTHENTICATING';
  whatsappState.qrRaw = null;
  whatsappState.qrDataUrl = null;
  console.log('[WhatsApp] Authentication successful! Session saved to .wwebjs_auth.');
});

// Event: Client Ready
whatsappClient.on('ready', () => {
  whatsappState.status = 'CONNECTED';
  whatsappState.qrRaw = null;
  whatsappState.qrDataUrl = null;
  whatsappState.clientInfo = {
    pushname: whatsappClient.info?.pushname || 'School Admin',
    number: whatsappClient.info?.wid?.user || '',
    platform: whatsappClient.info?.platform || 'web',
  };
  console.log(`[WhatsApp] Ready! Logged in as: ${whatsappState.clientInfo.pushname} (${whatsappState.clientInfo.number})`);
  resumeQueueIfNeeded();
});

// Event: Auth Failure
whatsappClient.on('auth_failure', (msg) => {
  whatsappState.status = 'ERROR';
  whatsappState.lastError = msg;
  console.error('[WhatsApp] Authentication failure:', msg);
});

// Event: Disconnected
whatsappClient.on('disconnected', (reason) => {
  whatsappState.status = 'DISCONNECTED';
  whatsappState.clientInfo = null;
  console.log('[WhatsApp] Disconnected. Reason:', reason);
  // Reinitialize client
  setTimeout(() => {
    try {
      whatsappClient.initialize();
    } catch (e) {
      console.error('Failed to re-initialize client:', e);
    }
  }, 5000);
});

// Start initialization
try {
  whatsappClient.initialize();
} catch (err) {
  console.error('[WhatsApp] Initialization error:', err);
  whatsappState.status = 'ERROR';
  whatsappState.lastError = err.message;
}

// -----------------------------------------------------------------------------
// REST API Endpoints
// -----------------------------------------------------------------------------

// 1. Health & Connection Status
app.get('/api/status', (req, res) => {
  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    whatsapp: {
      status: whatsappState.status,
      connected: whatsappState.status === 'CONNECTED',
      clientInfo: whatsappState.clientInfo,
      hasQr: Boolean(whatsappState.qrDataUrl),
      lastError: whatsappState.lastError,
    },
    smsGateway: {
      configured: Boolean(process.env.ANDROID_SMS_GATEWAY_URL || process.env.TEXTBEE_API_KEY),
      provider: process.env.TEXTBEE_API_KEY ? 'TextBee API' : 'Android HTTP SMS Gateway',
    },
  });
});

// 2. Get QR Code for Web Frontend UI
app.get('/api/qr', (req, res) => {
  res.json({
    status: whatsappState.status,
    qrDataUrl: whatsappState.qrDataUrl,
    rawQr: whatsappState.qrRaw,
    connected: whatsappState.status === 'CONNECTED',
  });
});

// 3. Send Single WhatsApp Message
app.post('/api/send-whatsapp', async (req, res) => {
  try {
    const { number, message } = req.body;

    if (!number || !message) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: number and message are required.',
      });
    }

    if (whatsappState.status !== 'CONNECTED') {
      return res.status(503).json({
        success: false,
        error: `WhatsApp client is not ready. Current status: ${whatsappState.status}. Please scan QR code first.`,
      });
    }

    const cleanedNumber = normalizePhoneNumber(number);
    if (!cleanedNumber || cleanedNumber.length < 10) {
      return res.status(400).json({
        success: false,
        error: `Invalid phone number format: "${number}". Please provide a valid phone number.`,
      });
    }

    const chatId = `${cleanedNumber}@c.us`;

    // Check if number is registered on WhatsApp (optional check)
    try {
      const isRegistered = await whatsappClient.isRegisteredUser(chatId);
      if (!isRegistered) {
        return res.status(404).json({
          success: false,
          error: `Phone number ${cleanedNumber} is not registered on WhatsApp.`,
        });
      }
    } catch {
      // Proceed even if registration check times out
    }

    const sentMessage = await whatsappClient.sendMessage(chatId, message);

    return res.json({
      success: true,
      channel: 'whatsapp',
      messageId: sentMessage.id?._serialized || sentMessage.id?.id,
      to: cleanedNumber,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[WhatsApp Send Error]:', error);
    return res.status(500).json({
      success: false,
      channel: 'whatsapp',
      error: error.message || 'Failed to send WhatsApp message.',
    });
  }
});

// 4. Send Single SMS via Android Phone Gateway (TextBee or Android HTTP Gateway)
app.post('/api/send-sms', async (req, res) => {
  try {
    const { number, message, gatewayUrl, apiKey, deviceId } = req.body;

    if (!number || !message) {
      return res.status(400).json({
        success: false,
        error: 'Missing required parameters: number and message are required.',
      });
    }

    const cleanedNumber = normalizePhoneNumber(number);
    const targetGatewayUrl = gatewayUrl || process.env.ANDROID_SMS_GATEWAY_URL;
    const targetApiKey = apiKey || process.env.TEXTBEE_API_KEY;
    const targetDeviceId = deviceId || process.env.TEXTBEE_DEVICE_ID;

    // Mode A: TextBee Gateway API (Cloud + Android App relay)
    if (targetApiKey && targetDeviceId) {
      const response = await axios.post(
        `https://api.textbee.dev/api/v1/gateway/devices/${targetDeviceId}/sendSMS`,
        {
          recipients: [cleanedNumber.startsWith('92') ? `+${cleanedNumber}` : cleanedNumber],
          message: message,
        },
        {
          headers: {
            'x-api-key': targetApiKey,
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );

      return res.json({
        success: true,
        channel: 'sms',
        provider: 'TextBee',
        to: cleanedNumber,
        response: response.data,
      });
    }

    // Mode B: Local Android HTTP SMS Gateway (App running HTTP server on phone e.g. SMSGate)
    if (targetGatewayUrl) {
      const response = await axios.post(
        `${targetGatewayUrl.replace(/\/$/, '')}/send`,
        {
          to: cleanedNumber,
          message: message,
        },
        {
          headers: { 'Content-Type': 'application/json' },
          timeout: 10000,
        }
      );

      return res.json({
        success: true,
        channel: 'sms',
        provider: 'Android Local Gateway',
        to: cleanedNumber,
        response: response.data,
      });
    }

    // Mode C: Simulated Android Gateway (when running in standalone dev mode)
    console.log(`[SMS Gateway Simulated] Sent to ${cleanedNumber}: "${message.substring(0, 50)}..."`);
    return res.json({
      success: true,
      channel: 'sms',
      provider: 'Simulation (Configure ANDROID_SMS_GATEWAY_URL or TEXTBEE_API_KEY for real SIM delivery)',
      to: cleanedNumber,
      simulated: true,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[SMS Send Error]:', error.response?.data || error.message);
    return res.status(500).json({
      success: false,
      channel: 'sms',
      error: error.response?.data?.message || error.message || 'Failed to dispatch SMS through Android Gateway.',
    });
  }
});

// 5. Disconnect / Logout WhatsApp Session
app.post('/api/disconnect-whatsapp', async (req, res) => {
  try {
    if (whatsappClient) {
      await whatsappClient.logout();
    }
    whatsappState.status = 'DISCONNECTED';
    whatsappState.clientInfo = null;
    whatsappState.qrDataUrl = null;
    whatsappState.qrRaw = null;

    setTimeout(() => {
      whatsappClient.initialize();
    }, 2000);

    return res.json({ success: true, message: 'Logged out. Initializing new QR code.' });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
});

// -----------------------------------------------------------------------------
// Persistent Anti-Ban Bulk Queue Engine (Survives PC Restart / Power Loss)
// -----------------------------------------------------------------------------
const QUEUE_STATE_FILE = path.join(__dirname, 'queue-state.json');
const MAX_QUEUE_ITEMS = 100000;

const DEFAULT_QUEUE_SETTINGS = {
  minDelaySec: 22,
  maxDelaySec: 38,
  batchSize: 40,
  cooldownMin: 30,
};

function createEmptyQueueState() {
  return {
    status: 'IDLE', // IDLE | RUNNING | COOLDOWN | PAUSED | COMPLETED
    items: [],
    currentIndex: 0,
    sentCount: 0,
    failedCount: 0,
    currentBatchSent: 0,
    pausedUntil: null,
    nextSendAt: null,
    startedAt: null,
    updatedAt: null,
    settings: { ...DEFAULT_QUEUE_SETTINGS },
    recentLogs: [],
  };
}

let queueState = createEmptyQueueState();
let queueTimer = null;

function saveQueueState() {
  try {
    queueState.updatedAt = new Date().toISOString();
    const tmpFile = `${QUEUE_STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(queueState, null, 2), 'utf8');
    fs.renameSync(tmpFile, QUEUE_STATE_FILE);
  } catch (err) {
    console.error('[Queue Save Error]:', err.message);
  }
}

function loadQueueState() {
  try {
    if (!fs.existsSync(QUEUE_STATE_FILE)) return;
    const raw = fs.readFileSync(QUEUE_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items)) {
      queueState = {
        ...createEmptyQueueState(),
        ...parsed,
        settings: { ...DEFAULT_QUEUE_SETTINGS, ...(parsed.settings || {}) },
        recentLogs: Array.isArray(parsed.recentLogs) ? parsed.recentLogs.slice(0, 30) : [],
      };
      console.log(
        `[Queue] Loaded saved state: status=${queueState.status}, progress=${queueState.currentIndex}/${queueState.items.length}`
      );
    }
  } catch (err) {
    console.error('[Queue Load Error]:', err.message);
  }
}

loadQueueState();

function appendQueueLog(entry) {
  queueState.recentLogs = [
    { ...entry, timestamp: new Date().toISOString() },
    ...(queueState.recentLogs || []),
  ].slice(0, 30);
}

function clearQueueTimer() {
  if (queueTimer) {
    clearTimeout(queueTimer);
    queueTimer = null;
  }
}

function sanitizeQueueSettings(input = {}) {
  const minDelaySec = Math.max(15, Math.min(120, Number(input.minDelaySec) || DEFAULT_QUEUE_SETTINGS.minDelaySec));
  const maxDelaySec = Math.max(minDelaySec, Math.min(180, Number(input.maxDelaySec) || DEFAULT_QUEUE_SETTINGS.maxDelaySec));
  const batchSize = Math.max(5, Math.min(100, Number(input.batchSize) || DEFAULT_QUEUE_SETTINGS.batchSize));
  const cooldownMin = Math.max(5, Math.min(120, Number(input.cooldownMin) || DEFAULT_QUEUE_SETTINGS.cooldownMin));
  return { minDelaySec, maxDelaySec, batchSize, cooldownMin };
}

function scheduleNextQueueStep() {
  clearQueueTimer();

  if (queueState.status !== 'RUNNING' && queueState.status !== 'COOLDOWN') {
    return;
  }

  if (queueState.currentIndex >= queueState.items.length) {
    queueState.status = 'COMPLETED';
    queueState.nextSendAt = null;
    queueState.pausedUntil = null;
    saveQueueState();
    console.log('[Queue] All queued messages processed!');
    return;
  }

  if (queueState.status === 'COOLDOWN') {
    const remainingMs = queueState.pausedUntil ? new Date(queueState.pausedUntil).getTime() - Date.now() : 0;
    if (remainingMs > 0) {
      queueState.nextSendAt = queueState.pausedUntil;
      saveQueueState();
      queueTimer = setTimeout(() => {
        queueState.status = 'RUNNING';
        queueState.currentBatchSent = 0;
        queueState.pausedUntil = null;
        saveQueueState();
        processNextQueueItem();
      }, remainingMs);
      return;
    }
    queueState.status = 'RUNNING';
    queueState.currentBatchSent = 0;
    queueState.pausedUntil = null;
    saveQueueState();
  }

  const { minDelaySec, maxDelaySec } = queueState.settings;
  const delaySec = minDelaySec + Math.floor(Math.random() * (maxDelaySec - minDelaySec + 1));
  const delayMs = delaySec * 1000;
  queueState.nextSendAt = new Date(Date.now() + delayMs).toISOString();
  saveQueueState();

  queueTimer = setTimeout(() => {
    processNextQueueItem();
  }, delayMs);
}

async function processNextQueueItem() {
  if (queueState.status !== 'RUNNING') return;

  if (whatsappState.status !== 'CONNECTED') {
    // Wait 15s and retry until WhatsApp reconnects
    queueState.nextSendAt = new Date(Date.now() + 15000).toISOString();
    saveQueueState();
    queueTimer = setTimeout(() => processNextQueueItem(), 15000);
    return;
  }

  if (queueState.currentIndex >= queueState.items.length) {
    queueState.status = 'COMPLETED';
    queueState.nextSendAt = null;
    saveQueueState();
    return;
  }

  const item = queueState.items[queueState.currentIndex];
  const cleanedNumber = normalizePhoneNumber(item.number);

  if (!cleanedNumber || cleanedNumber.length < 10) {
    queueState.failedCount += 1;
    appendQueueLog({
      studentName: item.studentName || 'Unknown',
      number: item.number || '-',
      status: 'FAILED',
      reason: 'Invalid phone number',
    });
  } else {
    try {
      const chatId = `${cleanedNumber}@c.us`;
      const isRegistered = await whatsappClient.isRegisteredUser(chatId).catch(() => true);
      if (!isRegistered) {
        queueState.failedCount += 1;
        appendQueueLog({
          studentName: item.studentName || 'Unknown',
          number: cleanedNumber,
          status: 'FAILED',
          reason: 'Not on WhatsApp',
        });
      } else {
        await whatsappClient.sendMessage(chatId, item.message);
        queueState.sentCount += 1;
        appendQueueLog({
          studentName: item.studentName || 'Unknown',
          number: cleanedNumber,
          status: 'SENT',
        });
      }
    } catch (err) {
      queueState.failedCount += 1;
      appendQueueLog({
        studentName: item.studentName || 'Unknown',
        number: cleanedNumber,
        status: 'FAILED',
        reason: err.message || 'Send error',
      });
    }
  }

  queueState.currentIndex += 1;
  queueState.currentBatchSent += 1;

  if (queueState.currentIndex >= queueState.items.length) {
    queueState.status = 'COMPLETED';
    queueState.nextSendAt = null;
    queueState.pausedUntil = null;
    saveQueueState();
    return;
  }

  // Enforce batch cooldown pause so WhatsApp never gets blasted
  if (queueState.currentBatchSent >= queueState.settings.batchSize) {
    const cooldownMs = queueState.settings.cooldownMin * 60 * 1000;
    queueState.status = 'COOLDOWN';
    queueState.pausedUntil = new Date(Date.now() + cooldownMs).toISOString();
    queueState.nextSendAt = queueState.pausedUntil;
    appendQueueLog({
      studentName: 'System Cooldown',
      number: '-',
      status: 'COOLDOWN',
      reason: `Batch limit (${queueState.settings.batchSize}) reached. Pausing ${queueState.settings.cooldownMin} min for anti-ban safety.`,
    });
    saveQueueState();
  } else {
    saveQueueState();
  }

  scheduleNextQueueStep();
}

function resumeQueueIfNeeded() {
  if (
    (queueState.status === 'RUNNING' || queueState.status === 'COOLDOWN') &&
    queueState.currentIndex < queueState.items.length
  ) {
    console.log(
      `[Queue] Auto-resuming unfinished queue from item ${queueState.currentIndex + 1}/${queueState.items.length}`
    );
    scheduleNextQueueStep();
  }
}

// 6. Queue Endpoints (Up to 100,000 students, anti-ban paced & crash-resumable)
app.post('/api/queue/start', (req, res) => {
  const { items, settings } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, error: 'Queue items array is required.' });
  }
  if (items.length > MAX_QUEUE_ITEMS) {
    return res.status(400).json({
      success: false,
      error: `Maximum ${MAX_QUEUE_ITEMS.toLocaleString()} items allowed per queue.`,
    });
  }

  clearQueueTimer();
  queueState = {
    ...createEmptyQueueState(),
    status: 'RUNNING',
    items: items.map((it) => ({
      id: it.id || '',
      number: it.number || '',
      message: it.message || '',
      studentName: it.studentName || '',
      parentName: it.parentName || '',
      amount: it.amount || '',
    })),
    startedAt: new Date().toISOString(),
    settings: sanitizeQueueSettings(settings),
  };
  saveQueueState();
  scheduleNextQueueStep();

  return res.json({
    success: true,
    message: `Safe queue started for ${items.length} recipients.`,
    status: queueState.status,
    total: queueState.items.length,
    settings: queueState.settings,
  });
});

app.get('/api/queue/status', (req, res) => {
  const total = queueState.items.length;
  const remaining = Math.max(0, total - queueState.currentIndex);
  const cooldownRemainingSec =
    queueState.status === 'COOLDOWN' && queueState.pausedUntil
      ? Math.max(0, Math.ceil((new Date(queueState.pausedUntil).getTime() - Date.now()) / 1000))
      : 0;

  return res.json({
    success: true,
    status: queueState.status,
    total,
    currentIndex: queueState.currentIndex,
    sentCount: queueState.sentCount,
    failedCount: queueState.failedCount,
    remaining,
    currentBatchSent: queueState.currentBatchSent,
    cooldownRemainingSec,
    nextSendAt: queueState.nextSendAt,
    pausedUntil: queueState.pausedUntil,
    settings: queueState.settings,
    recentLogs: queueState.recentLogs || [],
  });
});

app.post('/api/queue/pause', (req, res) => {
  if (queueState.status === 'RUNNING' || queueState.status === 'COOLDOWN') {
    clearQueueTimer();
    queueState.status = 'PAUSED';
    queueState.nextSendAt = null;
    saveQueueState();
  }
  return res.json({ success: true, status: queueState.status });
});

app.post('/api/queue/resume', (req, res) => {
  if (queueState.status === 'PAUSED' && queueState.currentIndex < queueState.items.length) {
    queueState.status = 'RUNNING';
    saveQueueState();
    scheduleNextQueueStep();
  }
  return res.json({ success: true, status: queueState.status });
});

app.post('/api/queue/cancel', (req, res) => {
  clearQueueTimer();
  queueState = createEmptyQueueState();
  saveQueueState();
  return res.json({ success: true, status: 'IDLE' });
});

// Serve Interactive Guide directly if opened on localhost:5001
app.get('/', (req, res) => {
  const guidePath = path.join(__dirname, 'School-WhatsApp-Gateway-Guide.html');
  if (fs.existsSync(guidePath)) {
    return res.sendFile(guidePath);
  }
  return res.json({ success: true, message: 'School WhatsApp Gateway Running', port: PORT });
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`\n🚀 Notification Gateway API running on: http://localhost:${PORT}`);
  console.log(`- Health Check:    GET  http://localhost:${PORT}/api/status`);
  console.log(`- Scan QR Code:    GET  http://localhost:${PORT}/api/qr`);
  console.log(`- Send WhatsApp:   POST http://localhost:${PORT}/api/send-whatsapp`);
  console.log(`- Send Android SMS:POST http://localhost:${PORT}/api/send-sms\n`);
});
