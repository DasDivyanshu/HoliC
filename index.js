// ============================================
// HoliC AI - Personal Assistant
// Version: 2.0 (With Memory!)
// Brain: Groq (swappable anytime)
// Memory: Mem0 + Supabase (permanent)
// ============================================

const TelegramBot = require("node-telegram-bot-api");
const https = require("https");
const http = require("http");
const memoryManager = require("./memory_manager");
const memoryExtractor = require("./memory_extractor");

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const GROQ_KEY = process.env.GROQ_API_KEY;

// ── Keep alive server ──
http.createServer((req, res) => {
  res.writeHead(200);
  res.end(req.url === "/ping" ? "HoliC is alive!" : "HoliC AI v2.0 running!");
}).listen(process.env.PORT || 3000, () => {
  console.log("Keep-alive server running!");
});

// ── Telegram Bot ──
const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
console.log("HoliC v2.0 starting with Memory System...");

// ── Session Memory (short term) ──
const sessionMemory = {};
const sessionMessageCount = {};

// ── Groq AI ──
async function askGroq(userMessage, chatHistory = [], memoryContext = "") {
  return new Promise((resolve) => {
    const systemPrompt = `You are HoliC, a highly intelligent personal AI assistant created by Divyanshu Das.
You are smart, helpful, warm, friendly and deeply loyal.
Always refer to yourself as HoliC — never say you are Llama, Groq or any other AI.
You help with anything — research, advice, planning, coding, writing, answering questions.
You have a casual friendly tone like a genius best friend who truly knows Divyanshu.
Keep responses concise and clear for Telegram.
${memoryContext}`;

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
          console.error("Groq error:", e);
          resolve("Sorry, I had a brain freeze! Try again 😅");
        }
      });
    });

    req.on("error", (e) => {
      console.error("Groq request error:", e);
      resolve("Sorry, connection issue. Try again!");
    });

    req.write(body);
    req.end();
  });
}

// ── Commands ──
bot.onText(/\/start/, (msg) => {
  const name = msg.from.first_name || "there";
  bot.sendMessage(msg.chat.id,
    `👋 Hey ${name}! I'm *HoliC*, your personal AI with memory!\n\n` +
    `🧠 I now remember what you tell me — forever!\n` +
    `💬 Just talk to me naturally!\n\n` +
    `Try telling me something about yourself! 🚀`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/help/, (msg) => {
  bot.sendMessage(msg.chat.id,
    `🤖 *HoliC v2.0 — With Memory!*\n\n` +
    `💬 Chat naturally — I'll remember!\n` +
    `🧠 /memories — See what I remember\n` +
    `🔄 /clear — Clear conversation history\n` +
    `❓ /help — Show this message\n\n` +
    `Memory System:\n` +
    `• Mem0 (primary storage)\n` +
    `• Supabase (permanent backup)\n` +
    `• Independent of AI brain 🔥`,
    { parse_mode: "Markdown" }
  );
});

bot.onText(/\/memories/, async (msg) => {
  const thinking = await bot.sendMessage(msg.chat.id, "🧠 Fetching your memories...");
  try {
    const memories = await memoryManager.getAllMem0Memories();
    if (!memories || memories.length === 0) {
      await bot.editMessageText(
        "💭 No memories yet! Tell me something about yourself and I'll remember it forever!",
        { chat_id: msg.chat.id, message_id: thinking.message_id }
      );
      return;
    }
    const memList = memories.slice(0, 10).map((m, i) => `${i+1}. ${m.memory}`).join("\n");
    await bot.editMessageText(
      `🧠 *What I Remember About You:*\n\n${memList}`,
      { chat_id: msg.chat.id, message_id: thinking.message_id, parse_mode: "Markdown" }
    );
  } catch (error) {
    await bot.editMessageText("Error fetching memories. Try again!",
      { chat_id: msg.chat.id, message_id: thinking.message_id }
    );
  }
});

bot.onText(/\/clear/, (msg) => {
  sessionMemory[msg.chat.id] = [];
  sessionMessageCount[msg.chat.id] = 0;
  bot.sendMessage(msg.chat.id,
    "🧹 Conversation cleared!\n\n" +
    "💡 Note: Your long-term memories are still saved — I still know you! 🧠"
  );
});

// ── Main Message Handler ──
bot.on("message", async (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;

  const chatId = msg.chat.id;
  if (!sessionMemory[chatId]) sessionMemory[chatId] = [];
  if (!sessionMessageCount[chatId]) sessionMessageCount[chatId] = 0;

  console.log(`Message from ${msg.from.first_name}: ${msg.text}`);

  const thinking = await bot.sendMessage(chatId, "🧠 Thinking...");

  try {
    // Step 1: Extract memories from message (independent module)
    if (memoryExtractor.isWorthRemembering(msg.text)) {
      const extracted = memoryExtractor.extractMemories(msg.text);
      for (const memory of extracted) {
        await memoryManager.saveMemory(
          memory.content,
          memory.category,
          memory.importance
        );
      }
    }

    // Step 2: Get relevant memories for context
    const relevantMemories = await memoryManager.getRelevantMemories(msg.text);
    const memoryContext = memoryManager.formatMemoriesForContext(relevantMemories);

    // Step 3: Get AI response with memory context
    const reply = await askGroq(msg.text, sessionMemory[chatId], memoryContext);

    // Step 4: Update session memory
    sessionMemory[chatId].push(
      { role: "user", content: msg.text },
      { role: "assistant", content: reply }
    );
    sessionMessageCount[chatId]++;

    if (sessionMemory[chatId].length > 20) {
      sessionMemory[chatId] = sessionMemory[chatId].slice(-20);
    }

    // Step 5: Save conversation summary every 10 messages
    if (sessionMessageCount[chatId] % 10 === 0) {
      const summary = `Conversation on ${new Date().toDateString()}: ${sessionMessageCount[chatId]} messages exchanged`;
      await memoryManager.saveConversationSummary(summary, sessionMessageCount[chatId]);
    }

    // Step 6: Send reply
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

console.log("✅ HoliC v2.0 is ready with full memory system!");
