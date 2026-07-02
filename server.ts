import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

// Parse large payloads (images)
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

// Lazy initialize Gemini client to prevent crashes if key is missing
let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY environment variable is required. Please set it in Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// 1. API: Posture and Object Hazard Analyzer
app.post("/api/analyze", async (req, res) => {
  try {
    const { image, poseState, objectType } = req.body;

    if (!image) {
      return res.status(400).json({ error: "Missing frame/image data for analysis." });
    }

    // Clean up base64 prefix if present
    const base64Data = image.replace(/^data:image\/[a-z]+;base64,/, "");

    const client = getAiClient();

    const imagePart = {
      inlineData: {
        mimeType: "image/jpeg",
        data: base64Data,
      },
    };

    const textPart = {
      text: `You are OmniKinetic, an elite real-time industrial safety agent and kinesiologist.
Your task is to analyze the user's lift posture and any object being lifted from the provided camera frame/visual representation.

Context clues provided by application:
- Pose Preset selected by user (if any): ${poseState || "Real webcam user lift"}
- Object type selected by user (if any): ${objectType || "Real webcam user item"}

Please run an elite kinesiology assessment and identify the object. Adhere to these constraints:
1. Speak in a highly natural, conversational, yet authoritative tone.
2. Address the user as "Alex".
3. Keep verbal responses (correctionSpeech) incredibly brief, clear, and direct (under 2 sentences). Seconds matter in physical injuries.
4. CRITICAL: If the posture shows lifting with the back, slouching, or lumbar bend, you MUST say exactly: "Stop, Alex! You're lifting with your lower lumbar spine. Drop your hips and lift with your legs."
5. CRITICAL: If the posture was previously incorrect but is now safe/optimal, you MUST say: "Form corrected. Perfect posture, safe to proceed."
6. Estimate the object's structural footprint (dimensions like 50cm x 30cm) and check for warning/hazard labels (e.g. Flame/Flammable, Chemical/Corrosive, Skull/Toxic, Heavy, Fragile/Glass, or none).

Provide your feedback strictly in the JSON format conforming to the requested schema. Do not include markdown wraps or anything except the JSON object.`,
    };

    const response = await client.models.generateContent({
      model: "gemini-3.5-flash",
      contents: { parts: [imagePart, textPart] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            correctionSpeech: {
              type: Type.STRING,
              description: "Extremely brief spoken guidance (under 2 sentences) addressing 'Alex'. Strictly use requested phrases for back lift or correction affirmation.",
            },
            riskLevel: {
              type: Type.STRING,
              description: "Evaluation of postural risk. Must be: 'DANGER', 'CAUTION', or 'OPTIMAL'.",
            },
            spineAngle: {
              type: Type.INTEGER,
              description: "Estimated angle of spinal tilt relative to vertical in degrees (0 = vertical/straight, 90 = horizontal).",
            },
            neckTilt: {
              type: Type.INTEGER,
              description: "Estimated angle of cervical/neck tilt forward in degrees (0 = aligned, 45+ = major tilt).",
            },
            hipPlacement: {
              type: Type.STRING,
              description: "Evaluation of hips. Must be: 'TOO_HIGH', 'DROPPED', or 'OPTIMAL'.",
            },
            detectedObject: {
              type: Type.STRING,
              description: "Name/description of the item detected or estimated from image.",
            },
            estimatedFootprint: {
              type: Type.STRING,
              description: "Estimated footprint dimensions, e.g. '50cm x 40cm x 35cm'.",
            },
            hazardLabels: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Array of detected hazard/warning signs, e.g. ['Flammable', 'Heavy', 'Fragile'] or empty/['None'].",
            },
            analysisDetails: {
              type: Type.STRING,
              description: "Authoritative, highly detailed kinesiology summary under 2 sentences, describing muscular/structural implications.",
            },
          },
          required: [
            "correctionSpeech",
            "riskLevel",
            "spineAngle",
            "neckTilt",
            "hipPlacement",
            "detectedObject",
            "estimatedFootprint",
            "hazardLabels",
            "analysisDetails",
          ],
        },
      },
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("No response content generated from Gemini.");
    }

    const parsedResult = JSON.parse(resultText.trim());
    return res.json(parsedResult);
  } catch (error: any) {
    console.error("Analysis Error:", error);
    return res.status(500).json({
      error: error.message || "Failed to analyze postural safety.",
      fallback: true,
    });
  }
});

// 2. API: Speech Synthesis (TTS) via Gemini TTS
app.post("/api/tts", async (req, res) => {
  try {
    const { text, voiceName } = req.body;

    if (!text) {
      return res.status(400).json({ error: "Missing text for voice synthesis." });
    }

    const client = getAiClient();
    const voice = voiceName || "Zephyr"; // Puck, Charon, Kore, Fenrir, Zephyr

    const promptText = `Say this safety command with absolute, authoritative, yet supportive tone: "${text}"`;

    const response = await client.models.generateContent({
      model: "gemini-3.1-flash-tts-preview",
      contents: [{ parts: [{ text: promptText }] }],
      config: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      throw new Error("Failed to synthesize audio from Gemini TTS model.");
    }

    return res.json({ audio: base64Audio });
  } catch (error: any) {
    console.error("TTS Error:", error);
    return res.status(500).json({
      error: error.message || "Failed to generate vocal guidance.",
      fallback: true,
    });
  }
});

// Vite / Static Files routing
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
    console.log(`[OmniKinetic Server] Started and running on http://localhost:${PORT}`);
  });
}

startServer();
