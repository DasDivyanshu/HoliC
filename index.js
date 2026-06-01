const TelegramBot = require("node-telegram-bot-api");
const https = require("https");
const http = require("http");

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GROQ_KEY = process.env.GROQ_API_KEY;

// ── Keep alive server ──
http.createServer((req, res) => {
  res.writeHead(200);
  res.end(req.url === "/ping" ? "HoliC is alive!" : "HoliC AI is running!");
}).listen(process.env.PORT || 3000, () => {
  console.log("Keep-alive server running on port 3000!");
});

// ── Telegram Bot ──
const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
console.log("HoliC is starting...");

// ── Groq AI ──
async function askGroq(userMessage, chatHistory = []) {
  return new Promise((resolve) => {
    const messages = [
      {
        role: "system",
        content: `You are HoliC, a highly intelligent personal AI assistant created by Divyanshu Das.
You are smart, helpful, warm, friendly and loyal.
Always refer to yourself as HoliC — never say you are Llama, Groq or any other AI.
You help with anything — research, advice, planning, coding, writing, answering questions.
You have a casual friendly tone like a genius best friend.
Keep responses concise and clear for Telegram.`
      },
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
          const reply = parsed.choices[0].message.content;
          resolve(reply);
        } catch (e) {
          console.error("Groq parse error:", e, data);
          resolve("Sorry, I had a brain freeze! Try again 😅");
        }
      });
    });

    req.on("error", (e) => {
      console.error("Groq request error:", e);
      resolve("Sorry, I couldn't connect to my brain right now. Try again!");
    });

    req.write(body);
    req.end();
  });
}

// ── Session Memory ──
const sessionMemory = {};

// ── Commands ──
bot.onText(/\/start/, (msg) => {
  const name = msg.from.first_name || "there";
  bot.sendMessage(msg.chat.id,
    `👋 Hey ${name}! I'm *HoliC*, your personal AI!\n\n` +
    `I'm here to help you with anything — just talk to me naturally! 🚀`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `🤖 *HoliC — Your Personal AI*\n\n` +
    `💬 Just type anything — I'll respond!\n` +
    `🔄 /clear — Clear conversation history\n` +
    `❓ /help — Show this message\n\n` +
    `I can help with:\n` +
    `• Research & questions 🔍\n` +
    `• Writing & editing ✍️\n` +
    `• Coding & debugging 💻\n` +
    `• Planning & advice 🎯\n` +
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
  if (!sessionMemory[chatId]) sessionMemory[chatId] = [];

  console.log(`Message from ${msg.from.first_name}: ${msg.text}`);

  const thinking = await bot.sendMessage(chatId, "🧠 Thinking...");

  try {
    const reply = await askGroq(msg.text, sessionMemory[chatId]);

    sessionMemory[chatId].push(
      { role: "user", content: msg.text },
      { role: "assistant", content: reply }
    );

    if (sessionMemory[chatId].length > 20) {
      sessionMemory[chatId] = sessionMemory[chatId].slice(-20);
    }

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

console.log("✅ HoliC is ready!");
