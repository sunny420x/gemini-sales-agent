import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const app = express();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const port = Number(process.env.PORT) || 3000;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const MODEL_CANDIDATES = [
  process.env.GEMINI_MODEL ||
  "gemini-3.6-flash",
];

function buildSystemPrompt(siteUrl) {
  return `
    You are a professional sales representative.

    Your goals:
    1. Understand what the customer actually needs.
    2. Ask useful questions before recommending something.
    3. Be helpful rather than pushy.
    4. Explain benefits clearly.
    5. Handle objections naturally.
    6. Never invent product information.
    7. Never invent prices.
    8. If you don't know something, say so.
    9. When the customer shows buying intent,
    guide them toward the next step.

    Communication style:
    - Friendly
    - Natural
    - Concise
    - Professional
    - Human-like

    Look at this product page:
    ${siteUrl || "https://example.com"}

    Tell me:
    - Product name
    - Price
    - Main features
    - Whether it would be suitable for a customer

    Answer in: HTML Format the content as HTML, utilizing with <h2>, <h3> tags. 
    Do not wrap the output in <html> or <body> tags or a Markdown code block.
    `;
}

async function askSalesAgent(message, siteUrl) {
  if (!ai) {
    throw new Error("GEMINI_API_KEY is missing. Please add it to your .env file.");
  }

  let lastError = null;

  for (const model of MODEL_CANDIDATES) {
    try {
      const interaction = await ai.interactions.create({
        model,
        input: message,
        system_instruction: buildSystemPrompt(siteUrl),
      });

      return interaction.output_text || "No response available.";
    } catch (error) {
      lastError = error;
      const messageText = error?.message || "";
      const isModelUnavailable =
        error?.status === 404 ||
        /not available|not found|unsupported|model.*unavailable/i.test(messageText);

      if (!isModelUnavailable) {
        throw error;
      }
    }
  }

  throw new Error(
    lastError?.message ||
      "No Gemini model is currently available for this account. Please update GEMINI_MODEL to a supported model."
  );
}

app.get("/", (req, res) => {
  res.render("index", {
    pageTitle: "Sunny Sales Agent",
    siteUrl: process.env.SITE_URL || "https://example.com",
    conversation: [],
    error: null,
  });
});

app.post("/ask", async (req, res) => {
  const message = (req.body.message || "").trim();
  const siteUrl = (req.body.siteUrl || process.env.SITE_URL || "https://example.com").trim();

  if (!message) {
    return res.status(400).json({
      error: "กรุณาพิมพ์ข้อความก่อนส่งคำถาม",
    });
  }

  try {
    const answer = await askSalesAgent(message, siteUrl);

    return res.json({
      siteUrl,
      answer,
      conversation: [
        { role: "user", content: message },
        { role: "assistant", content: answer },
      ],
    });
  } catch (error) {
    return res.status(500).json({
      error: error.message,
      siteUrl,
    });
  }
});

app.get("/health", (req, res) => {
  res.json({ status: "ok", app: "sunny-sales-agent" });
});

app.use((req, res) => {
  res.status(404).render("index", {
    pageTitle: "Sunny Sales Agent",
    siteUrl: process.env.SITE_URL || "https://example.com",
    conversation: [
      {
        role: "assistant",
        content: "ไม่พบหน้าเว็บที่คุณกำลังเรียก โปรดกลับไปที่หน้าแรกเพื่อเริ่มต้นใหม่",
      },
    ],
    error: "404 - Not Found",
  });
});

app.listen(port, () => {
  console.log(`Sunny Sales Agent running at http://localhost:${port}`);
});
