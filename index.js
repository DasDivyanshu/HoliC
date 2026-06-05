// ============================================
// HoliC AI - Personal Assistant
// Version: 4.0 
// Brain: Groq (swappable anytime)
// Memory: Mem0 + Supabase (permanent)
// Search: DuckDuckGo (free)
// Voice: Groq Whisper (free)
// WhatsApp: Twilio Sandbox (private)
// Daily Briefing: Every morning 8 AM
// ============================================

const TelegramBot = require("node-telegram-bot-api");
const https = require("https");
const http = require("http");
const fs = require("fs");
const memoryManager = require("./memory_manager");
const memoryExtractor = require("./memory_extractor");
const webSearch = require("./web_search");
const whatsapp = require("./whatsapp");

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GROQ_KEY = process.env.GROQ_API_KEY;
const OWNER_TELEGRAM = process.env.OWNER_TELEGRAM_ID;

// ── Keep alive server ──
http.createServer((req, res) => {
  res.writeHead(200);
  res.end(req.url === "/ping" ? "HoliC is alive!" : "HoliC AI v4.0");
}).listen(process.env.PORT || 3000, () => {
  console.log("Keep-alive server running!");
});

// ── Telegram Bot ──
const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
console.log("HoliC v4.0 — Memory + Search + Voice + WhatsApp + Briefing!");

// ── Session Memory ──
const sessionMemory = {};

// ── Groq AI ──
async function askGroq(userMessage, chatHistory = [], memoryContext = "", searchContext = "") {
  return new Promise((resolve) => {
    const systemPrompt = `You are HoliC, a highly intelligent personal AI assistant created by Divyanshu Das.
You are smart, helpful, warm, friendly and deeply loyal.
Always refer to yourself as HoliC.
You have a casual friendly tone like a genius best friend.
Keep responses concise and clear for messaging apps.
${memoryContext}
${searchContext}`;

    const messages = [
      { role: "system", content: systemPrompt },
      ...chatHistory,
      { role: "user", content: userMessage }
    ];

    const body = JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages,
      max_tokens: 1024,
      temperature: 0.7
    });

    const options = {
      hostname: "api.groq.com",
      path: "/openai/v1/chat/completions",
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_KEY}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => data += chunk);
      res.on("end", () => {
        try {
          resolve(JSON.parse(data).choices[0].message.content);
        } catch (e) {
          resolve("Sorry, brain freeze! Try again 😅");
        }
      });
    });

    req.on("error", () => resolve("Connection issue. Try again!"));
    req.write(body);
    req.end();
  });
}

// ── Transcribe Voice ──
async function transcribeVoice(filePath) {
  return new Promise((resolve) => {
    try {
      const fileData = fs.readFileSync(filePath);
      const boundary = "----FormBoundary" + Date.now();
      const header = Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="voice.ogg"\r\nContent-Type: audio/ogg\r\n\r\n`);
      const footer = Buffer.from(`\r\n--${boundary}\r\nContent-Disposition: form-data; name="model"\r\n\r\nwhisper-large-v3\r\n--${boundary}--\r\n`);
      const body = Buffer.concat([header, fileData, footer]);

      const options = {
        hostname: "api.groq.com",
        path: "/openai/v1/audio/transcriptions",
        method: "POST",
        headers: {
          "Authorization": `Bearer ${GROQ_KEY}`,
          "Content-Type": `multipart/form-data; boundary=${boundary}`,
          "Content-Length": body.length
        }
      };

      const req = https.request(options, (res) => {
        let data = "";
        res.on("data", (chunk) => data += chunk);
        res.on("end", () => {
          try { resolve(JSON.parse(data).text || "Could not transcribe"); }
          catch (e) { resolve("Could not transcribe voice message"); }
        });
      });

      req.on("error", () => resolve("Voice transcription failed"));
      req.write(body);
      req.end();
    } catch (e) {
      resolve("Could not read voice file");
    }
  });
}

// ── Process any message ──
async function processMessage(chatId, messageText, thinkingMsgId, platform = "telegram") {
  try {
    // Save memories
    if (memoryExtractor.isWorthRemembering(messageText)) {
      const extracted = memoryExtractor.extractMemories(messageText);
      for (const memory of extracted) {
        await memoryManager.saveMemory(memory.content, memory.category, memory.importance);
      }
    }

    // Get memory context
    const relevantMemories = await memoryManager.getRelevantMemories(messageText);
    const memoryContext = memoryManager.formatMemoriesForContext(relevantMemories);

    // Web search if needed
    let searchContext = "";
    if (webSearch.needsWebSearch(messageText)) {
      if (platform === "telegram" && thinkingMsgId) {
        await bot.editMessageText("🔍 Searching the web...", {
          chat_id: chatId, message_id: thinkingMsgId
        });
      }
      const results = await webSearch.searchWeb(messageText);
      if (results) searchContext = `\n\nWeb Search:\n${webSearch.formatForAI(results, messageText)}`;
    }

    // Get AI reply
    const reply = await askGroq(messageText, sessionMemory[chatId] || [], memoryContext, searchContext);

    // Update session
    if (!sessionMemory[chatId]) sessionMemory[chatId] = [];
    sessionMemory[chatId].push(
      { role: "user", content: messageText },
      { role: "assistant", content: reply }
    );
    if (sessionMemory[chatId].length > 20) {
      sessionMemory[chatId] = sessionMemory[chatId].slice(-20);
    }

    // Send reply
    if (platform === "telegram" && thinkingMsgId) {
      await bot.editMessageText(reply, {
        chat_id: chatId,
        message_id: thinkingMsgId,
        parse_mode: "Markdown"
      });
    } else if (platform === "whatsapp") {
      await whatsapp.sendWhatsApp(chatId, reply);
    }

    return reply;
  } catch (error) {
    console.error("Process error:", error);
    const errMsg = "⚠️ Something went wrong. Try again!";
    if (platform === "telegram" && thinkingMsgId) {
      await bot.editMessageText(errMsg, { chat_id: chatId, message_id: thinkingMsgId });
    }
  }
}

// ── Daily Morning Briefing ──
async function sendDailyBriefing() {
  console.log("Sending daily briefing...");
  try {
    const briefingPrompt = `Generate a morning briefing for Divyanshu Das. Include:
1. Warm good morning greeting
2. Motivational quote
3. Quick weather note for Sitamarhi, Bihar India
4. Top 2-3 tech/AI news highlights
5. IPhO study reminder
6. One tip for the day
Keep it friendly, concise and energizing!`;

    const briefing = await askGroq(briefingPrompt, [], "", "");

    // Send to Telegram
    if (OWNER_TELEGRAM) {
      await bot.sendMessage(OWNER_TELEGRAM,
        `☀️ *Good Morning Divyanshu!*\n\n${briefing}`,
        { parse_mode: "Markdown" }
      );
    }

    // Send to WhatsApp
    await whatsapp.sendToOwner(`☀️ Good Morning Divyanshu!\n\n${briefing}`);

    console.log("Daily briefing sent! ✅");
  } catch (error) {
    console.error("Briefing error:", error);
  }
}

// ── Schedule Daily Briefing at 8 AM IST ──
function scheduleDailyBriefing() {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffset);
  
  const next8AM = new Date(istNow);
  next8AM.setHours(8, 0, 0, 0);
  if (istNow.getHours() >= 8) next8AM.setDate(next8AM.getDate() + 1);
  
  const msUntil8AM = next8AM - istNow;
  console.log(`Next briefing in ${Math.round(msUntil8AM/1000/60)} minutes`);
  
  setTimeout(() => {
    sendDailyBriefing();
    setInterval(sendDailyBriefing, 24 * 60 * 60 * 1000);
  }, msUntil8AM);
}

scheduleDailyBriefing();

// ── WhatsApp Webhook Handler ──
const express_handler = http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/whatsapp") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const params = new URLSearchParams(body);
        const from = params.get("From")?.replace("whatsapp:", "");
        const message = params.get("Body");
        const ownerNumber = process.env.OWNER_WHATSAPP;

        // Only respond to owner
        if (from && message && from === ownerNumber) {
          console.log(`WhatsApp from owner: ${message}`);
          await processMessage(from, message, null, "whatsapp");
        }
      } catch (e) {
        console.error("WhatsApp webhook error:", e);
      }
      res.writeHead(200);
      res.end("OK");
    });
  } else if (req.url === "/ping") {
    res.writeHead(200);
    res.end("HoliC is alive!");
  } else {
    res.writeHead(200);
    res.end("HoliC AI v4.0");
  }
});

// ── Telegram Commands ──
bot.onText(/\/start/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `👋 Hey ${msg.from.first_name}! I'm *HoliC v4.0*!\n\n` +
    `🧠 Long-term memory\n` +
    `🌐 Web search\n` +
    `🎤 Voice messages\n` +
    `📱 WhatsApp integration\n` +
    `☀️ Daily morning briefing\n\n` +
    `Just talk to me! 🚀`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `🤖 *HoliC v4.0*\n\n` +
    `💬 Chat — text or voice\n` +
    `🧠 /memories — What I remember\n` +
    `☀️ /briefing — Morning briefing now\n` +
    `🔄 /clear — Clear conversation\n` +
    `❓ /help — This message`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/briefing/, async (msg) => {
  await bot.sendMessage(msg.chat.id, "☀️ Generating your briefing...");
  await sendDailyBriefing();
});

bot.onText(/\/memories/, async (msg) => {
  const thinking = await bot.sendMessage(msg.chat.id, "🧠 Fetching memories...");
  try {
    const memories = await memoryManager.getAllMem0Memories();
    if (!memories || memories.length === 0) {
      await bot.editMessageText("💭 No memories yet! Tell me about yourself!",
        { chat_id: msg.chat.id, message_id: thinking.message_id });
      return;
    }
    const memList = memories.slice(0, 10).map((m, i) => `${i+1}. ${m.memory}`).join("\n");
    await bot.editMessageText(`🧠 *What I Remember:*\n\n${memList}`,
      { chat_id: msg.chat.id, message_id: thinking.message_id, parse_mode: "Markdown" });
  } catch (e) {
    await bot.editMessageText("Error fetching memories.",
      { chat_id: msg.chat.id, message_id: thinking.message_id });
  }
});

bot.onText(/\/clear/, (msg) => {
  sessionMemory[msg.chat.id] = [];
  bot.sendMessage(msg.chat.id, "🧹 Cleared! Long-term memories still safe 🧠");
});

// ── Voice Handler ──
bot.on("voice", async (msg) => {
  const chatId = msg.chat.id;
  const thinking = await bot.sendMessage(chatId, "🎤 Transcribing...");
  try {
    const file = await bot.getFile(msg.voice.file_id);
    const tmpPath = `/tmp/voice_${Date.now()}.ogg`;
    const fileStream = fs.createWriteStream(tmpPath);
    const url = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${file.file_path}`;
    
    await new Promise((resolve, reject) => {
      https.get(url, (response) => {
        response.pipe(fileStream);
        fileStream.on("finish", () => { fileStream.close(); resolve(); });
      }).on("error", reject);
    });

    const transcription = await transcribeVoice(tmpPath);
    try { fs.unlinkSync(tmpPath); } catch (e) {}

    await bot.editMessageText(
      `🎤 *You said:* "${transcription}"\n\n🧠 Thinking...`,
      { chat_id: chatId, message_id: thinking.message_id, parse_mode: "Markdown" }
    );

    await processMessage(chatId, transcription, thinking.message_id);
  } catch (error) {
    console.error("Voice error:", error);
    await bot.editMessageText("❌ Voice failed. Try again!",
      { chat_id: chatId, message_id: thinking.message_id });
  }
});

// ── Text Handler ──
bot.on("message", async (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;
  const chatId = msg.chat.id;
  if (!sessionMemory[chatId]) sessionMemory[chatId] = [];
  const thinking = await bot.sendMessage(chatId, "🧠 Thinking...");
  await processMessage(chatId, msg.text, thinking.message_id);
});

console.log("✅ HoliC v4.0 ready!");
