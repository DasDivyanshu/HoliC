// ============================================
// HoliC AI - Personal Assistant
// Version: 3.0 (Memory + Web Search + Voice!)
// Brain: Groq (swappable anytime)
// Memory: Mem0 + Supabase (permanent)
// Search: DuckDuckGo (free, no key needed)
// Voice: Telegram voice → text conversion
// ============================================

const TelegramBot = require("node-telegram-bot-api");
const https = require("https");
const http = require("http");
const fs = require("fs");
const path = require("path");
const memoryManager = require("./memory_manager");
const memoryExtractor = require("./memory_extractor");
const webSearch = require("./web_search");

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GROQ_KEY = process.env.GROQ_API_KEY;

// ── Keep alive server ──
http.createServer((req, res) => {
  res.writeHead(200);
  res.end(req.url === "/ping" ? "HoliC is alive!" : "HoliC AI v3.0 running!");
}).listen(process.env.PORT || 3000, () => {
  console.log("Keep-alive server running!");
});

// ── Telegram Bot ──
const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
console.log("HoliC v3.0 starting — Memory + Search + Voice!");

// ── Session Memory ──
const sessionMemory = {};
const sessionMessageCount = {};

// ── Download file from Telegram ──
async function downloadFile(fileId) {
  return new Promise(async (resolve, reject) => {
    try {
      const file = await bot.getFile(fileId);
      const filePath = file.file_path;
      const url = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;
      
      const tmpPath = `/tmp/voice_${Date.now()}.ogg`;
      const fileStream = fs.createWriteStream(tmpPath);
      
      https.get(url, (response) => {
        response.pipe(fileStream);
        fileStream.on("finish", () => {
          fileStream.close();
          resolve(tmpPath);
        });
      }).on("error", reject);
    } catch (error) {
      reject(error);
    }
  });
}

// ── Transcribe voice using Groq Whisper ──
async function transcribeVoice(filePath) {
  return new Promise((resolve, reject) => {
    try {
      const fileData = fs.readFileSync(filePath);
      const boundary = "----FormBoundary" + Date.now();
      
      const header = Buffer.from(
        `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="file"; filename="voice.ogg"\r\n` +
        `Content-Type: audio/ogg\r\n\r\n`
      );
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
          try {
            const parsed = JSON.parse(data);
            resolve(parsed.text || "Could not transcribe voice message");
          } catch (e) {
            resolve("Could not transcribe voice message");
          }
        });
      });

      req.on("error", reject);
      req.write(body);
      req.end();
    } catch (error) {
      reject(error);
    }
  });
}

// ── Groq AI ──
async function askGroq(userMessage, chatHistory = [], memoryContext = "", searchContext = "") {
  return new Promise((resolve) => {
    const systemPrompt = `You are HoliC, a highly intelligent personal AI assistant created by Divyanshu Das.
You are smart, helpful, warm, friendly and deeply loyal.
Always refer to yourself as HoliC — never say you are Llama, Groq or any other AI.
You help with anything — research, advice, planning, coding, writing, answering questions.
You have a casual friendly tone like a genius best friend who truly knows Divyanshu.
Keep responses concise and clear for Telegram.
${memoryContext}
${searchContext}`;

    const messages = [
      { role: "system", content: systemPrompt },
      ...chatHistory,
      { role: "user", content: userMessage }
    ];

    const body = JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: messages,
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
          const parsed = JSON.parse(data);
          resolve(parsed.choices[0].message.content);
        } catch (e) {
          resolve("Sorry, I had a brain freeze! Try again 😅");
        }
      });
    });

    req.on("error", () => resolve("Sorry, connection issue. Try again!"));
    req.write(body);
    req.end();
  });
}

// ── Process message (text or transcribed voice) ──
async function processMessage(chatId, messageText, thinkingMsgId, firstName) {
  try {
    // Step 1: Extract and save memories
    if (memoryExtractor.isWorthRemembering(messageText)) {
      const extracted = memoryExtractor.extractMemories(messageText);
      for (const memory of extracted) {
        await memoryManager.saveMemory(memory.content, memory.category, memory.importance);
      }
    }

    // Step 2: Get relevant memories
    const relevantMemories = await memoryManager.getRelevantMemories(messageText);
    const memoryContext = memoryManager.formatMemoriesForContext(relevantMemories);

    // Step 3: Web search if needed
    let searchContext = "";
    if (webSearch.needsWebSearch(messageText)) {
      await bot.editMessageText("🔍 Searching the web...", {
        chat_id: chatId,
        message_id: thinkingMsgId
      });
      const results = await webSearch.searchWeb(messageText);
      searchContext = results ? `\n\nWeb Search Results:\n${webSearch.formatForAI(results, messageText)}` : "";
      await bot.editMessageText("🧠 Thinking...", {
        chat_id: chatId,
        message_id: thinkingMsgId
      });
    }

    // Step 4: Get AI response
    const reply = await askGroq(messageText, sessionMemory[chatId] || [], memoryContext, searchContext);

    // Step 5: Update session
    if (!sessionMemory[chatId]) sessionMemory[chatId] = [];
    sessionMemory[chatId].push(
      { role: "user", content: messageText },
      { role: "assistant", content: reply }
    );
    if (sessionMemory[chatId].length > 20) {
      sessionMemory[chatId] = sessionMemory[chatId].slice(-20);
    }

    // Step 6: Send reply
    await bot.editMessageText(reply, {
      chat_id: chatId,
      message_id: thinkingMsgId,
      parse_mode: "Markdown"
    });

  } catch (error) {
    console.error("Process error:", error);
    await bot.editMessageText("⚠️ Something went wrong. Please try again!", {
      chat_id: chatId,
      message_id: thinkingMsgId
    });
  }
}

// ── Commands ──
bot.onText(/\/start/, (msg) => {
  const name = msg.from.first_name || "there";
  bot.sendMessage(msg.chat.id,
    `👋 Hey ${name}! I'm *HoliC v3.0*!\n\n` +
    `🧠 I remember everything you tell me\n` +
    `🌐 I can search the web for you\n` +
    `🎤 I understand voice messages!\n\n` +
    `Just talk to me — text or voice! 🚀`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `🤖 *HoliC v3.0 — Features*\n\n` +
    `💬 Chat naturally — text or voice\n` +
    `🌐 Web search — ask anything current\n` +
    `🧠 /memories — See what I remember\n` +
    `🔄 /clear — Clear conversation\n` +
    `❓ /help — This message\n\n` +
    `*Voice:* Just send a voice message!\n` +
    `*Search:* Ask about news, prices, weather 🔥`,
    { parse_mode: "Markdown" }
  );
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
  } catch (error) {
    await bot.editMessageText("Error fetching memories.",
      { chat_id: msg.chat.id, message_id: thinking.message_id });
  }
});

bot.onText(/\/clear/, (msg) => {
  sessionMemory[msg.chat.id] = [];
  bot.sendMessage(msg.chat.id, "🧹 Chat cleared! Long-term memories still safe! 🧠");
});

// ── Voice Message Handler ──
bot.on("voice", async (msg) => {
  const chatId = msg.chat.id;
  const thinking = await bot.sendMessage(chatId, "🎤 Transcribing voice message...");
  
  try {
    const filePath = await downloadFile(msg.voice.file_id);
    const transcription = await transcribeVoice(filePath);
    
    // Clean up temp file
    try { fs.unlinkSync(filePath); } catch (e) {}
    
    console.log(`Voice transcribed: ${transcription}`);
    
    await bot.editMessageText(`🎤 *You said:* "${transcription}"\n\n🧠 Thinking...`,
      { chat_id: chatId, message_id: thinking.message_id, parse_mode: "Markdown" });
    
    await processMessage(chatId, transcription, thinking.message_id, msg.from.first_name);
    
  } catch (error) {
    console.error("Voice error:", error);
    await bot.editMessageText("❌ Couldn't process voice message. Try again!",
      { chat_id: chatId, message_id: thinking.message_id });
  }
});

// ── Text Message Handler ──
bot.on("message", async (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;
  
  const chatId = msg.chat.id;
  if (!sessionMemory[chatId]) sessionMemory[chatId] = [];
  
  console.log(`Message from ${msg.from.first_name}: ${msg.text}`);
  const thinking = await bot.sendMessage(chatId, "🧠 Thinking...");
  
  await processMessage(chatId, msg.text, thinking.message_id, msg.from.first_name);
});

console.log("✅ HoliC v3.0 ready — Memory + Web Search + Voice!");
