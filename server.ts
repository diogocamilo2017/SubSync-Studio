import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Increase request size limits for base64 audio uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

// Initialize GoogleGenAI client lazily or safely
let ai: GoogleGenAI | null = null;
const apiKey = process.env.GEMINI_API_KEY;

if (apiKey) {
  ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Helper to pause execution for a given time
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Robust content generation wrapper with exponential backoff retry for transient 503/UNAVAILABLE errors
async function generateContentWithRetry(aiClient: GoogleGenAI, params: any, maxRetries = 3) {
  let attempt = 0;
  while (true) {
    try {
      return await aiClient.models.generateContent(params);
    } catch (err: any) {
      attempt++;
      const errorMessage = typeof err === "object" && err !== null ? (err.message || JSON.stringify(err)) : String(err);
      
      const isTransient = errorMessage.includes("503") || 
                          errorMessage.includes("high demand") || 
                          errorMessage.includes("UNAVAILABLE") || 
                          errorMessage.includes("overloaded") ||
                          err.status === 503 ||
                          err.statusCode === 503;

      const isQuota = errorMessage.includes("429") ||
                      errorMessage.includes("RESOURCE_EXHAUSTED") ||
                      errorMessage.includes("Quota exceeded") ||
                      err.status === 429 ||
                      err.status === "RESOURCE_EXHAUSTED" ||
                      err.statusCode === 429;
      
      if ((isTransient || isQuota) && attempt <= maxRetries) {
        let backoffMs = Math.pow(2, attempt) * 1500 + Math.random() * 1000;
        
        if (isQuota) {
          // Check for "Please retry in <number>s" or "<number>ms"
          const secondsMatch = errorMessage.match(/Please\s+retry\s+in\s+([0-9.]+)\s*s/i);
          const msMatch = errorMessage.match(/Please\s+retry\s+in\s+([0-9.]+)\s*ms/i);
          if (secondsMatch && secondsMatch[1]) {
            const parsedSec = parseFloat(secondsMatch[1]);
            backoffMs = Math.min(parsedSec * 1000 + 500, 15000); // Wait up to 15 seconds
          } else if (msMatch && msMatch[1]) {
            const parsedMs = parseFloat(msMatch[1]);
            backoffMs = Math.min(parsedMs + 100, 15000);
          } else {
            backoffMs = Math.pow(2, attempt) * 3000 + Math.random() * 1000;
          }
          console.warn(`[Gemini API Quota Warning] 429 Rate Limit encountered. Retrying in ${backoffMs.toFixed(0)}ms (Attempt ${attempt}/${maxRetries})...`);
        } else {
          console.warn(`[Gemini API Warning] 503/High Demand encountered. Retrying in ${backoffMs.toFixed(0)}ms (Attempt ${attempt}/${maxRetries})...`);
        }
        
        await sleep(backoffMs);
        continue;
      }
      throw err;
    }
  }
}

// API endpoint for Audio Transcription using Gemini 3.5 Flash
app.post("/api/transcribe", async (req, res) => {
  try {
    if (!apiKey || !ai) {
      return res.status(500).json({
        error: "Chave de API do Gemini (GEMINI_API_KEY) não configurada no servidor. Por favor, adicione-a no painel de segredos (Secrets) nas configurações.",
      });
    }

    const { audio, mimeType } = req.body;

    if (!audio) {
      return res.status(400).json({ error: "Nenhum dado de áudio fornecido." });
    }

    if (!mimeType) {
      return res.status(400).json({ error: "MimeType do áudio não especificado." });
    }

    // Prepare audio part for Gemini
    const audioPart = {
      inlineData: {
        data: audio,
        mimeType: mimeType,
      },
    };

    const promptText = 
      "Transcreva o áudio de forma extremamente precisa e detalhada palavra por palavra em ordem cronológica contínua. " +
      "Para cada palavra falada, determine seu tempo exato de início (start) e fim (end) em segundos (exemplo: 1.25) desde o início do áudio. " +
      "Mapeie todas as palavras com muita precisão temporal para que possamos sincronizá-las em um player de áudio/vídeo. " +
      "Além disso, identifique se a palavra é tônica ou pronunciada com ênfase especial (isStressed: true ou false). " +
      "Retorne um JSON contendo uma lista sob a chave 'subtitles'.";

    const response = await generateContentWithRetry(ai, {
      model: "gemini-3.5-flash",
      contents: [
        audioPart,
        { text: promptText }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subtitles: {
              type: Type.ARRAY,
              description: "Lista ordenada de palavras com marcações temporais e ênfase.",
              items: {
                type: Type.OBJECT,
                properties: {
                  word: { 
                    type: Type.STRING, 
                    description: "A palavra falada sem pontuação colada para facilitar destaque (ex: 'hoje' em vez de 'hoje,')." 
                  },
                  start: { 
                    type: Type.NUMBER, 
                    description: "Tempo de início em segundos (ex: 0.12)" 
                  },
                  end: { 
                    type: Type.NUMBER, 
                    description: "Tempo de fim em segundos (ex: 0.45)" 
                  },
                  isStressed: { 
                    type: Type.BOOLEAN, 
                    description: "Define se a palavra é tônica/enfatizada" 
                  }
                },
                required: ["word", "start", "end", "isStressed"]
              }
            }
          },
          required: ["subtitles"]
        }
      }
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("O Gemini retornou uma resposta vazia.");
    }

    // Parse safety
    let data;
    try {
      data = JSON.parse(responseText.trim());
    } catch (parseErr) {
      console.error("Erro ao analisar JSON do Gemini:", responseText);
      throw new Error("O formato de resposta do modelo não pôde ser analisado como JSON.");
    }

    res.json(data);
  } catch (err: any) {
    console.error("Erro na transcrição:", err);
    let userFriendlyError = "Falha na transcrição automática pelo Gemini.";
    const errorMessage = typeof err === "object" && err !== null ? (err.message || JSON.stringify(err)) : String(err);
    
    if (
      errorMessage.includes("RESOURCE_EXHAUSTED") ||
      errorMessage.includes("quota") ||
      errorMessage.includes("Quota exceeded") ||
      errorMessage.includes("429") ||
      err.status === 429 ||
      err.status === "RESOURCE_EXHAUSTED" ||
      err.statusCode === 429
    ) {
      userFriendlyError = "Limite de requisições excedido (Gemini API 429 / RESOURCE_EXHAUSTED). A cota do modelo Gemini no plano gratuito foi temporariamente esgotada. Por favor, aguarde alguns instantes e tente novamente ou adicione suas legendas manualmente usando o botão '+'.";
    } else if (
      errorMessage.includes("503") ||
      errorMessage.includes("high demand") ||
      errorMessage.includes("UNAVAILABLE") ||
      errorMessage.includes("overloaded") ||
      err.status === 503 ||
      err.status === "UNAVAILABLE" ||
      err.statusCode === 503
    ) {
      userFriendlyError = "O serviço de IA do Gemini está temporariamente sobrecarregado ou indisponível devido a alta demanda (Erro 503). Por favor, aguarde alguns segundos e tente novamente ou insira as legendas de forma manual.";
    } else {
      userFriendlyError = "Falha na transcrição pelo Gemini: " + (err.message || errorMessage);
    }

    res.status(500).json({
      error: userFriendlyError,
    });
  }
});

// Configure Vite or Static Assets serving
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[LegendaAI Server] Servidor executando em http://localhost:${PORT}`);
  });
}

startServer();
