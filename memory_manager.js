// ============================================
// HoliC Memory Manager
// Version: 1.0
// Independent of AI brain — works with ANY AI
// Storage: Mem0 (primary) + Supabase (backup)
// ============================================

const https = require("https");

const MEM0_API_KEY = process.env.MEM0_API_KEY;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY;
const USER_ID = "divyanshu_holic_owner";

// ── Helper: HTTPS Request ──
function httpsRequest(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => data += chunk);
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve(data);
        }
      });
    });
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

// ══════════════════════════════════════
// MEM0 FUNCTIONS (Primary Memory)
// ══════════════════════════════════════

// Save memory to Mem0
async function saveToMem0(content, category = "general") {
  try {
    const body = JSON.stringify({
      messages: [{ role: "user", content: content }],
      user_id: USER_ID,
      metadata: {
        category: category,
        timestamp: new Date().toISOString(),
        source: "holic_conversation"
      }
    });

    const options = {
      hostname: "api.mem0.ai",
      path: "/v1/memories/",
      method: "POST",
      headers: {
        "Authorization": `Token ${MEM0_API_KEY}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      }
    };

    const result = await httpsRequest(options, body);
    console.log("Memory saved to Mem0 ✅");
    return result;
  } catch (error) {
    console.error("Mem0 save error:", error);
    return null;
  }
}

// Search memories from Mem0
async function searchMem0(query) {
  try {
    const body = JSON.stringify({
      query: query,
      user_id: USER_ID,
      limit: 10
    });

    const options = {
      hostname: "api.mem0.ai",
      path: "/v1/memories/search/",
      method: "POST",
      headers: {
        "Authorization": `Token ${MEM0_API_KEY}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      }
    };

    const result = await httpsRequest(options, body);
    return result;
  } catch (error) {
    console.error("Mem0 search error:", error);
    return [];
  }
}

// Get all memories from Mem0
async function getAllMem0Memories() {
  try {
    const options = {
      hostname: "api.mem0.ai",
      path: `/v1/memories/?user_id=${USER_ID}&limit=50`,
      method: "GET",
      headers: {
        "Authorization": `Token ${MEM0_API_KEY}`,
        "Content-Type": "application/json"
      }
    };

    const result = await httpsRequest(options);
    return result;
  } catch (error) {
    console.error("Mem0 get all error:", error);
    return [];
  }
}

// ══════════════════════════════════════
// SUPABASE FUNCTIONS (Backup Storage)
// ══════════════════════════════════════

// Save memory to Supabase
async function saveToSupabase(memoryData) {
  try {
    const body = JSON.stringify({
      user_id: USER_ID,
      content: memoryData.content,
      category: memoryData.category || "general",
      importance: memoryData.importance || 5,
      source: "holic_conversation",
      created_at: new Date().toISOString()
    });

    const url = new URL(SUPABASE_URL);
    const options = {
      hostname: url.hostname,
      path: "/rest/v1/memories",
      method: "POST",
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        "Prefer": "return=minimal"
      }
    };

    await httpsRequest(options, body);
    console.log("Memory backed up to Supabase ✅");
  } catch (error) {
    console.error("Supabase save error:", error);
  }
}

// Save conversation summary to Supabase
async function saveConversationSummary(summary, messageCount) {
  try {
    const body = JSON.stringify({
      user_id: USER_ID,
      summary: summary,
      message_count: messageCount,
      created_at: new Date().toISOString()
    });

    const url = new URL(SUPABASE_URL);
    const options = {
      hostname: url.hostname,
      path: "/rest/v1/conversations",
      method: "POST",
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        "Prefer": "return=minimal"
      }
    };

    await httpsRequest(options, body);
    console.log("Conversation saved to Supabase ✅");
  } catch (error) {
    console.error("Supabase conversation error:", error);
  }
}

// ══════════════════════════════════════
// MAIN MEMORY FUNCTIONS
// ══════════════════════════════════════

// Save memory to BOTH Mem0 and Supabase
async function saveMemory(content, category = "general", importance = 5) {
  // Save to Mem0 (primary)
  await saveToMem0(content, category);

  // Backup to Supabase
  await saveToSupabase({ content, category, importance });
}

// Get relevant memories for a message
async function getRelevantMemories(userMessage) {
  try {
    const memories = await searchMem0(userMessage);
    if (!memories || memories.length === 0) return "";

    const memoryText = memories
      .slice(0, 5)
      .map(m => `- ${m.memory}`)
      .join("\n");

    return memoryText;
  } catch (error) {
    console.error("Get memories error:", error);
    return "";
  }
}

// Format memories for HoliC's context
function formatMemoriesForContext(memories) {
  if (!memories || memories.trim() === "") return "";
  return `\n\nWhat you remember about Divyanshu:\n${memories}\n\nUse this to personalize your response naturally.`;
}

module.exports = {
  saveMemory,
  getRelevantMemories,
  formatMemoriesForContext,
  saveConversationSummary,
  getAllMem0Memories
};
