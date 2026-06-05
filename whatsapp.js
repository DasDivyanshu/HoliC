// ============================================
// HoliC WhatsApp Integration
// Version: 1.0
// Private — only Divyanshu can use this
// Powered by Twilio WhatsApp Sandbox
// ============================================

const https = require("https");

const TWILIO_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_WHATSAPP = "whatsapp:+14155238886";
const OWNER_WHATSAPP = process.env.OWNER_WHATSAPP;

// ── Send WhatsApp message ──
async function sendWhatsApp(to, message) {
  return new Promise((resolve, reject) => {
    const body = new URLSearchParams({
      From: TWILIO_WHATSAPP,
      To: `whatsapp:${to}`,
      Body: message
    }).toString();

    const auth = Buffer.from(`${TWILIO_SID}:${TWILIO_TOKEN}`).toString("base64");

    const options = {
      hostname: "api.twilio.com",
      path: `/2010-04-01/Accounts/${TWILIO_SID}/Messages.json`,
      method: "POST",
      headers: {
        "Authorization": `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => data += chunk);
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          console.log("WhatsApp sent ✅:", parsed.sid);
          resolve(parsed);
        } catch (e) {
          resolve(data);
        }
      });
    });

    req.on("error", (e) => {
      console.error("WhatsApp send error:", e);
      reject(e);
    });

    req.write(body);
    req.end();
  });
}

// ── Send WhatsApp to owner (Divyanshu) ──
async function sendToOwner(message) {
  if (!OWNER_WHATSAPP) {
    console.error("OWNER_WHATSAPP not set!");
    return;
  }
  return sendWhatsApp(OWNER_WHATSAPP, message);
}

module.exports = {
  sendWhatsApp,
  sendToOwner
};
