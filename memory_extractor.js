// ============================================
// HoliC Memory Extractor
// Version: 1.0
// COMPLETELY INDEPENDENT of AI brain
// Works with Groq, Claude, GPT, ANY AI
// Rule-based + Pattern matching
// Never needs to be changed when switching AI
// ============================================

// ── Categories ──
const CATEGORIES = {
  IDENTITY: "identity",
  GOALS: "goals_projects",
  KNOWLEDGE: "knowledge_vault",
  EMOTIONAL: "emotional_patterns",
  TIMELINE: "life_timeline",
  SOCIAL: "social_graph",
  PREFERENCES: "preferences"
};

// ── Patterns for extraction ──
const PATTERNS = {
  // Identity patterns
  name: [
    /my name is ([a-zA-Z\s]+)/i,
    /i am ([a-zA-Z\s]+), nice/i,
    /call me ([a-zA-Z\s]+)/i
  ],
  age: [
    /i am (\d+) years old/i,
    /i'm (\d+) years old/i,
    /my age is (\d+)/i,
    /i turned (\d+)/i
  ],
  location: [
    /i live in ([a-zA-Z\s,]+)/i,
    /i am from ([a-zA-Z\s,]+)/i,
    /i'm from ([a-zA-Z\s,]+)/i,
    /i'm in ([a-zA-Z\s,]+)/i,
    /i stay in ([a-zA-Z\s,]+)/i
  ],
  occupation: [
    /i am a ([a-zA-Z\s]+)/i,
    /i work as ([a-zA-Z\s]+)/i,
    /i'm a ([a-zA-Z\s]+)/i,
    /i study ([a-zA-Z\s]+)/i,
    /i'm studying ([a-zA-Z\s]+)/i
  ],

  // Goals patterns
  goal: [
    /my goal is (.+)/i,
    /i want to (.+)/i,
    /i'm trying to (.+)/i,
    /i plan to (.+)/i,
    /i aim to (.+)/i,
    /my dream is (.+)/i,
    /i wish to (.+)/i
  ],
  project: [
    /i am working on (.+)/i,
    /i'm building (.+)/i,
    /my project is (.+)/i,
    /i started (.+)/i,
    /i launched (.+)/i
  ],

  // Preferences patterns
  like: [
    /i love (.+)/i,
    /i like (.+)/i,
    /i enjoy (.+)/i,
    /i prefer (.+)/i,
    /my favorite (.+) is (.+)/i,
    /i'm into (.+)/i,
    /i'm passionate about (.+)/i
  ],
  dislike: [
    /i hate (.+)/i,
    /i don't like (.+)/i,
    /i dislike (.+)/i,
    /i can't stand (.+)/i
  ],

  // Emotional patterns
  feeling: [
    /i feel (.+)/i,
    /i am feeling (.+)/i,
    /i'm feeling (.+)/i,
    /i felt (.+)/i,
    /i am (.+) today/i,
    /today i am (.+)/i
  ],
  stress: [
    /i am stressed (.+)/i,
    /i'm stressed (.+)/i,
    /i am worried (.+)/i,
    /i'm anxious (.+)/i
  ],

  // Timeline patterns
  achievement: [
    /i achieved (.+)/i,
    /i completed (.+)/i,
    /i finished (.+)/i,
    /i graduated (.+)/i,
    /i won (.+)/i,
    /i got (.+)/i
  ]
};

// ── Main extraction function ──
function extractMemories(message) {
  const extracted = [];
  const lowerMessage = message.toLowerCase();

  // Check identity
  for (const pattern of PATTERNS.name) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User's name is ${match[1].trim()}`,
        category: CATEGORIES.IDENTITY,
        importance: 10
      });
    }
  }

  for (const pattern of PATTERNS.age) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User is ${match[1]} years old`,
        category: CATEGORIES.IDENTITY,
        importance: 9
      });
    }
  }

  for (const pattern of PATTERNS.location) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User lives in ${match[1].trim()}`,
        category: CATEGORIES.IDENTITY,
        importance: 8
      });
    }
  }

  for (const pattern of PATTERNS.occupation) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User is a ${match[1].trim()}`,
        category: CATEGORIES.IDENTITY,
        importance: 8
      });
    }
  }

  // Check goals
  for (const pattern of PATTERNS.goal) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User wants to ${match[1].trim()}`,
        category: CATEGORIES.GOALS,
        importance: 8
      });
    }
  }

  for (const pattern of PATTERNS.project) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User is working on ${match[1].trim()}`,
        category: CATEGORIES.GOALS,
        importance: 7
      });
    }
  }

  // Check preferences
  for (const pattern of PATTERNS.like) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User likes/loves ${match[1].trim()}`,
        category: CATEGORIES.PREFERENCES,
        importance: 6
      });
    }
  }

  for (const pattern of PATTERNS.dislike) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User dislikes ${match[1].trim()}`,
        category: CATEGORIES.PREFERENCES,
        importance: 6
      });
    }
  }

  // Check emotions
  for (const pattern of PATTERNS.feeling) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User felt ${match[1].trim()} on ${new Date().toDateString()}`,
        category: CATEGORIES.EMOTIONAL,
        importance: 5
      });
    }
  }

  // Check achievements
  for (const pattern of PATTERNS.achievement) {
    const match = message.match(pattern);
    if (match) {
      extracted.push({
        content: `User achieved: ${match[1].trim()} on ${new Date().toDateString()}`,
        category: CATEGORIES.TIMELINE,
        importance: 9
      });
    }
  }

  return extracted;
}

// ── Check if message is worth remembering ──
function isWorthRemembering(message) {
  const importantKeywords = [
    "my name", "i am", "i'm", "i live", "i love", "i hate",
    "my goal", "i want", "i plan", "i work", "i study",
    "i feel", "i achieved", "i completed", "i started",
    "my project", "my dream", "i'm building", "remember",
    "important", "don't forget", "keep in mind"
  ];

  const lowerMessage = message.toLowerCase();
  return importantKeywords.some(keyword => lowerMessage.includes(keyword));
}

module.exports = {
  extractMemories,
  isWorthRemembering,
  CATEGORIES
};
