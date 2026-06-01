const TelegramBot = require("node-telegram-bot-api");
const https = require("https");
const http = require("http");

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GEMINI_KEY = process.env.GEMINI_API_KEY;

// ── Keep alive server for UptimeRobot ──
http.createServer((req, res) => {
  if (req.url === "/ping") {
    res.writeHead(200);
    res.end("HoliC is alive!");
  } else {
    res.writeHead(200);
    res.end("HoliC AI is running!");
  }
}).listen(process.env.PORT || 3000, () => {
  console.log("Keep-alive server running!");
});

// ── Telegram Bot ──
const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
console.log("HoliC is starting...");

// ── Gemini AI ──
async function askGemini(userMessage, chatHistory = []) {
  return new Promise((resolve) => {
    const body = JSON.stringify({
      system_instruction: {
        parts: [{
          text: `You are HoliC, a highly intelligent personal AI assistant created by Divyanshu Das. 
You are smart, helpful, warm, friendly and loyal. 
Always refer to yourself as HoliC.
You help with anything — research, advice, planning, coding, writing, answering questions.
You have a casual, friendly tone like a best friend who is also a genius.
Keep responses concise and clear for Telegram.
Never say you are Gemini or any other AI — you are HoliC.`
        }]
      },
      contents: [
        ...chatHistory,
        { role: "user", parts: [{ text: userMessage }] }
      ]
    });

    const options = {
      hostname: "generativelanguage.googleapis.com",
      path: `/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_KEY}`,
      method: "POST",
      headers: {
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
          const reply = parsed.candidates[0].content.parts[0].text;
          resolve(reply);
        } catch (e) {
          console.error("Gemini parse error:", e);
          resolve("Sorry, I had a brain freeze! Try again 😅");
        }
      });
    });

    req.on("error", (e) => {
      console.error("Gemini request error:", e);
      resolve("Sorry, I couldn't connect to my brain right now. Try again!");
    });

    req.write(body);
    req.end();
  });
}

// ── Chat History (short term memory per session) ──
const sessionMemory = {};

// ── Commands ──
bot.onText(/\/start/, (msg) => {
  const name = msg.from.first_name || "there";
  bot.sendMessage(msg.chat.id,
    `👋 Hey ${name}! I'm *HoliC*, your personal AI assistant!\n\n` +
    `I'm here to help you with anything — just talk to me naturally!\n\n` +
    `🧠 Ask me anything, I'm ready! 🚀`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `🤖 *HoliC — Your Personal AI*\n\n` +
    `💬 Just type anything — I'll respond!\n` +
    `🔄 /clear — Clear our conversation history\n` +
    `❓ /help — Show this message\n\n` +
    `I can help with:\n` +
    `• Research & questions\n` +
    `• Writing & editing\n` +
    `• Coding & debugging\n` +
    `• Planning & advice\n` +
    `• And much more! 🔥`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/clear/, (msg) => {
  sessionMemory[msg.chat.id] = [];
  bot.sendMessage(msg.chat.id, "🧹 Conversation cleared! Fresh start!");
});

// ── Main Message Handler ──
bot.on("message", async (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;

  const chatId = msg.chat.id;

  // Initialize session memory
  if (!sessionMemory[chatId]) sessionMemory[chatId] = [];

  console.log(`Message from ${msg.from.first_name}: ${msg.text}`);

  // Show thinking message
  const thinking = await bot.sendMessage(chatId, "🧠 Thinking...");

  try {
    // Get response from Gemini with chat history
    const reply = await askGemini(msg.text, sessionMemory[chatId]);

    // Save to session memory (keep last 10 exchanges)
    sessionMemory[chatId].push(
      { role: "user", parts: [{ text: msg.text }] },
      { role: "model", parts: [{ text: reply }] }
    );
    if (sessionMemory[chatId].length > 20) {
      sessionMemory[chatId] = sessionMemory[chatId].slice(-20);
    }

    // Edit thinking message with real reply
    await bot.editMessageText(reply, {
      chat_id: chatId,
      message_id: thinking.message_id,
      parse_mode: "Markdown"
    });

  } catch (error) {
    console.error("Error:", error);
    await bot.editMessageText(
      "⚠️ Something went wrong. Please try again!",
      { chat_id: chatId, message_id: thinking.message_id }
    );
  }
});

console.log("✅ HoliC is ready and waiting for messages!");
