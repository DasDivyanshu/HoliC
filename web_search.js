// ============================================
// HoliC Web Search Module
// Version: 1.0
// Uses DuckDuckGo API — completely free
// No API key needed!
// Independent module — works with ANY AI
// ============================================

const https = require("https");

// ── Search the web using DuckDuckGo ──
async function searchWeb(query) {
  return new Promise((resolve) => {
    const encodedQuery = encodeURIComponent(query);
    
    const options = {
      hostname: "api.duckduckgo.com",
      path: `/?q=${encodedQuery}&format=json&no_html=1&skip_disambig=1`,
      method: "GET",
      headers: {
        "User-Agent": "HoliC-AI/1.0"
      }
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => data += chunk);
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          const results = formatResults(parsed, query);
          resolve(results);
        } catch (e) {
          console.error("Search parse error:", e);
          resolve(null);
        }
      });
    });

    req.on("error", (e) => {
      console.error("Search error:", e);
      resolve(null);
    });

    req.end();
  });
}

// ── Format search results ──
function formatResults(data, query) {
  const results = [];

  // Abstract (main answer)
  if (data.AbstractText && data.AbstractText.length > 0) {
    results.push({
      type: "abstract",
      text: data.AbstractText,
      source: data.AbstractSource,
      url: data.AbstractURL
    });
  }

  // Answer (instant answer)
  if (data.Answer && data.Answer.length > 0) {
    results.push({
      type: "answer",
      text: data.Answer
    });
  }

  // Definition
  if (data.Definition && data.Definition.length > 0) {
    results.push({
      type: "definition",
      text: data.Definition,
      source: data.DefinitionSource
    });
  }

  // Related topics
  if (data.RelatedTopics && data.RelatedTopics.length > 0) {
    const topics = data.RelatedTopics
      .filter(t => t.Text)
      .slice(0, 3)
      .map(t => ({ type: "related", text: t.Text }));
    results.push(...topics);
  }

  return results.length > 0 ? results : null;
}

// ── Format results for AI context ──
function formatForAI(results, query) {
  if (!results || results.length === 0) {
    return `No direct results found for "${query}". Please answer based on your knowledge.`;
  }

  let context = `Web search results for "${query}":\n\n`;
  
  for (const result of results.slice(0, 3)) {
    if (result.type === "answer") {
      context += `Direct Answer: ${result.text}\n\n`;
    } else if (result.type === "abstract") {
      context += `From ${result.source || "web"}: ${result.text}\n\n`;
    } else if (result.type === "definition") {
      context += `Definition: ${result.text}\n\n`;
    } else if (result.type === "related") {
      context += `Related: ${result.text}\n\n`;
    }
  }

  return context;
}

// ── Detect if search is needed ──
function needsWebSearch(message) {
  const searchTriggers = [
    // Current info
    "what is the", "what are the", "who is", "who are",
    "when is", "when was", "where is", "where are",
    "how much", "how many", "price of", "cost of",
    // News & current events  
    "latest", "recent", "current", "today", "yesterday",
    "this week", "this month", "right now", "news",
    "update", "new", "released", "announced",
    // Weather
    "weather", "temperature", "forecast", "rain",
    // Search intent
    "search", "find", "look up", "google",
    "tell me about", "what happened", "results of",
    // Sports & entertainment
    "score", "match", "game", "movie", "song",
    // Tech
    "specs", "features", "review", "vs",
    // Finance
    "stock", "crypto", "bitcoin", "rate", "exchange"
  ];

  const lowerMessage = message.toLowerCase();
  return searchTriggers.some(trigger => lowerMessage.includes(trigger));
}

module.exports = {
  searchWeb,
  formatForAI,
  needsWebSearch
};
