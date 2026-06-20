import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());

// Initialize Gemini SDK with telemetry header
const getGeminiClient = (): GoogleGenAI | null => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    console.warn("GEMINI_API_KEY is not configured or using placeholder.");
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
};

// Tool helper: Clean Youtube URLs and extract Youtube Video ID
function extractVideoId(urlStr: string): string | null {
  try {
    const trimmed = urlStr.trim();
    if (!trimmed) return null;
    
    // Regular expressions for various YouTube URL formats
    const patterns = [
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([^&\s]+)/i,
      /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([^?\s]+)/i,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([^?\s]+)/i,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([^?\s]+)/i,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/v\/([^?\s]+)/i,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/live\/([^?\s]+)/i,
    ];

    for (const pattern of patterns) {
      const match = trimmed.match(pattern);
      if (match && match[1]) {
        return match[1];
      }
    }

    // Try a general URL search param check fallback
    const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (url.hostname.includes("youtube.com") || url.hostname.includes("youtu.be")) {
      const v = url.searchParams.get("v");
      if (v) return v;
      const pathnameParts = url.pathname.split("/");
      const lastPart = pathnameParts[pathnameParts.length - 1];
      if (lastPart && lastPart !== "watch") return lastPart;
    }
  } catch (e) {
    // Ignore invalid url parse errors, try basic Regex search
  }
  return null;
}

// 1. API: Get Video Information via standard noembed / Youtube oEmbed
app.get("/api/video-info", async (req, res) => {
  const videoUrl = req.query.url as string;
  if (!videoUrl) {
    return res.status(400).json({ error: "Missing YouTube URL parameter." });
  }

  const videoId = extractVideoId(videoUrl);
  
  try {
    // We use noembed.com or youtube oembed which is fast and requires no API key.
    // Encoded URL is fed to the oembed endpoint
    const oEmbedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(videoUrl)}&format=json`;
    const response = await fetch(oEmbedUrl);
    
    if (!response.ok) {
      // Try fallback to noembed
      const noEmbedFallback = `https://noembed.com/embed?url=${encodeURIComponent(videoUrl)}`;
      const fallbackResponse = await fetch(noEmbedFallback);
      if (!fallbackResponse.ok) {
        throw new Error("Unable to fetch video details from oEmbed providers.");
      }
      const data = await fallbackResponse.json();
      return res.json({
        id: videoId || "unknown",
        title: data.title || "YouTube Video",
        author: data.author_name || "Unknown Channel",
        thumbnail: data.thumbnail_url || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : ""),
        provider: "noembed",
      });
    }

    const data = await response.json();
    return res.json({
      id: videoId || "unknown",
      title: data.title || "YouTube Video",
      author: data.author_name || "Unknown Channel",
      thumbnail: data.thumbnail_url || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : ""),
      provider: "youtube",
    });

  } catch (err: any) {
    console.error("Error fetching video oEmbed info:", err.message);
    
    // Generious recovery: generate plausible info if we have the video ID
    if (videoId) {
      return res.json({
        id: videoId,
        title: `YouTube Video (ID: ${videoId})`,
        author: "YouTube Creator",
        thumbnail: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
        provider: "fallback-id-generation",
      });
    }

    return res.status(422).json({
      error: "Could not fetch details for this video URL. Please verify the link.",
      details: err.message,
    });
  }
});

// 2. API: Proxy Download queries to Cobalt API to protect client IP & avoid CORS
app.post("/api/download-proxy", async (req, res) => {
  const { url: videoUrl, quality = "1080", format = "mp3", isAudioOnly = false } = req.body;

  if (!videoUrl) {
    return res.status(400).json({ error: "YouTube Video URL is required." });
  }

  try {
    // Construct request body according to Cobalt API Spec
    const cobaltBody = {
      url: videoUrl,
      videoQuality: quality, // "144", "240", "360", "480", "720", "1080", "1440", "2160"
      audioFormat: format === "mp3" ? "mp3" : "best", // "mp3", "ogg", "wav", "opus"
      isAudioOnly: isAudioOnly,
      filenameStyle: "pretty", // classic, pretty, basic, nerdy
      downloadMode: "auto"
    };

    console.log("Sending download request to Cobalt for url:", videoUrl, "Is audio:", isAudioOnly);

    const cobaltResponse = await fetch("https://api.cobalt.tools/", {
      method: "POST",
      headers: {
        "Accept": "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(cobaltBody),
    });

    if (!cobaltResponse.ok) {
      const errText = await cobaltResponse.text();
      console.error(`Cobalt responded with error status ${cobaltResponse.status}:`, errText);
      throw new Error(`Primary downloader server returned status ${cobaltResponse.status}`);
    }

    const data = await cobaltResponse.json();
    return res.json(data);

  } catch (err: any) {
    console.error("Cobalt proxy fetch error:", err.message);
    return res.status(502).json({
      error: "The primary downloader service is currently heavily loaded or blocked by YouTube's rate limits.",
      details: err.message,
      troubleshoot: true
    });
  }
});

// 3. API: Gemini video content analyzer & search assistant
app.post("/api/gemini-analyze", async (req, res) => {
  const { url: videoUrl, title, author, mode = "summary", chatHistory = [] } = req.body;

  if (!videoUrl) {
    return res.status(400).json({ error: "Video URL is required." });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: "Gemini AI companion features are unavailable because the GEMINI_API_KEY is not configured.",
    });
  }

  const videoId = extractVideoId(videoUrl);

  try {
    let systemInstruction = "";
    let promptSubject = "";

    if (mode === "summary") {
      systemInstruction = `You are an expert video content analyst. The user is downloading a YouTube video titled "${title}" by channel "${author}".
Since you cannot watch the video file directly, use your extensive background knowledge and Google Search capabilities to find detailed information about this specific video (Video ID: ${videoId}) and its content.
Construct a highly structured, beautiful, and extensive educational summary of the video. Write in professional, objective display typography markdown.
Include:
1. **Overview**: A 3-sentence hook and premise of the video.
2. **Key Concepts & Timestamps**: Analyze what topics are discussed (outline plausible chapters and lessons).
3. **Core Takeaways**: Bullet points outlining critical educational or entertainment points.
4. **Summary & Discussion**: Detailed synthesis of the concepts.
Avoid speculative warnings. Do not mention you are an AI model unless necessary. Make it feel highly premium and accurate.`;
      promptSubject = `Provide a comprehensive educational summary of the YouTube video titled "${title}" by "${author}". Use Google Search to look up the video topic and key details about this specific upload if available.`;
    } else if (mode === "study-guide") {
      systemInstruction = `You are a professional educational companion. The user is downloading a YouTube video titled "${title}" by channel "${author}" for study purposes.
Use your broad knowledge and Search capabilities to write a comprehensive Study Guide and cheat sheet based on this video's topic.
Format your output in clean, readable markdown with elegant spacing.
Include:
- **Concept definitions**: Explanations of core terminologies and theories.
- **Formulas or Core Frameworks**: Structural guidelines, coding principles, mathematical rules, or key steps described in the topic.
- **Deep-Dive Notes**: Expanded educational content on the topic.
- **Quick Quiz**: 3 multiple-choice testing questions about the video topic to help the user review, complete with an hidden expandable answer key.`;
      promptSubject = `Create an extensive study guide and cheat sheet for the YouTube video titled "${title}" by "${author}". Use search grounding to pull up relevant facts or context.`;
    } else {
      // Chat mode
      systemInstruction = `You are a conversational video tutor. The user is downloading a YouTube video titled "${title}" by channel "${author}" and wants to discuss it.
Engage in helpful, clear discussion about the video's subject, using your knowledge and Google Search grounding to supply factual references. Keep answers concise, helpful, and formatted in neat markdown.`;
      promptSubject = `Based on the video "${title}" by "${author}", answer the following user question: ${chatHistory[chatHistory.length - 1]?.text || "Hello!"}`;
    }

    console.log(`Calling Gemini (gemini-3.5-flash) for video "${title}" in mode ${mode}...`);

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: promptSubject,
      config: {
        systemInstruction,
        tools: [{ googleSearch: {} }], // Enable grounding to retrieve real content context!
      },
    });

    const resultText = response.text;
    return res.json({ result: resultText });

  } catch (err: any) {
    console.error("Gemini analysis error:", err);
    return res.status(502).json({
      error: "Failed to generate AI response. Please try again.",
      details: err.message,
    });
  }
});

// Vite Development or Production static hosting integration
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static frontend files in production
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[GrabTube Server] running on http://localhost:${PORT} in ${process.env.NODE_ENV || "development"} mode.`);
  });
}

startServer();
