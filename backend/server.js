import express from "express";
import http from "http";
import { Server as SocketIOServer } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import { GoogleGenerativeAI } from "@google/generative-ai";

import connectDB from "./config/db.js";
import authRoutes from "./routes/auth.js";

dotenv.config();
connectDB();  // ✅ connect to MongoDB

const app = express();
const server = http.createServer(app);

// Get LAN IP manually (replace with your own from ipconfig/ifconfig)
const LAN_IP = "http://10.40.162.44:3000";

// Allow localhost, LAN frontend, and mobile devices on the same network
const FRONTEND_ORIGINS = [
  "http://localhost:3000",
  `http://${LAN_IP}:3000`
];

const io = new SocketIOServer(server, {
  cors: {
    origin: FRONTEND_ORIGINS,
    methods: ["GET", "POST"]
  }
});

// Middlewares
app.use(cors({ 
  origin: FRONTEND_ORIGINS, 
  credentials: true 
}));
app.use(express.json({ limit: "25mb" })); // allow large canvas images

// ===== In-memory whiteboard state (simple: list of strokes) =====
let strokes = []; // each stroke: { points:[{x,y}], color, width, id }
let lastClearedAt = Date.now();

// Routes
app.use("/api/auth", authRoutes);

io.on("connection", (socket) => {
  // Send current state to the new client
  socket.emit("init", { strokes, lastClearedAt });
  
  // WebRTC signaling events
  socket.on("user-joined", () => {
    socket.broadcast.emit("user-joined", socket.id);
  });

  socket.on("offer", (offer, userId) => {
    socket.to(userId).emit("offer", offer, socket.id);
  });

  socket.on("answer", (answer, userId) => {
    socket.to(userId).emit("answer", answer, socket.id);
  });

  socket.on("ice-candidate", (candidate, userId) => {
    socket.to(userId).emit("ice-candidate", candidate, socket.id);
  });

  // Broadcast new stroke segments
  socket.on("draw", (payload) => {
    // payload: { segment: {from:{x,y}, to:{x,y}, color, width, strokeId} }
    io.emit("draw", payload);
  });

  // When a stroke completes, persist it
  socket.on("stroke:complete", (stroke) => {
    // stroke: { points:[{x,y}], color, width, id }
    strokes.push(stroke);
    if (strokes.length > 5000) strokes = strokes.slice(-4000);
  });

  // Clear board
  socket.on("clear", () => {
    strokes = [];
    lastClearedAt = Date.now();
    io.emit("clear", { lastClearedAt });
  });

  // Handle user disconnection
  socket.on("disconnect", () => {
    socket.broadcast.emit("user-left", socket.id);
  });
});

// ====== Gemini AI Services ======
const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || "");

// Summarization endpoint
app.post("/api/summarize", async (req, res) => {
  try {
    const { imageDataUrl, extraPrompt } = req.body;
    if (!process.env.GOOGLE_API_KEY) {
      return res.status(500).json({ error: "Missing GOOGLE_API_KEY on server." });
    }
    if (!imageDataUrl || !imageDataUrl.startsWith("data:image/")) {
      return res.status(400).json({ error: "imageDataUrl (data URL) is required." });
    }

    // Extract base64 data
    const [meta, b64] = imageDataUrl.split(",");
    const mime = meta.split(":")[1].split(";")[0] || "image/png";

    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash"
    });

    const prompt = `
You are a helpful meeting scribe. Summarize the content of this whiteboard image.
- Extract key points, headings, lists, equations, diagrams (describe briefly).
- If handwriting is unclear, infer sensibly and mark with (?).
- Provide a concise bullet summary and 1-2 action items.
${extraPrompt ? "\nUser context: " + extraPrompt : ""}`.trim();

    const result = await model.generateContent([
      { text: prompt },
      { inlineData: { data: b64, mimeType: mime } }
    ]);

    const text = result?.response?.text?.() || "(No summary text returned)";
    return res.json({ summary: text });
  } catch (err) {
    console.error("Summarize error:", err);
    return res.status(500).json({ error: "Failed to summarize whiteboard." });
  }
});

// Drawing command processing endpoint
app.post("/api/process-drawing-command", async (req, res) => {
  try {
    const { command, canvasWidth = 800, canvasHeight = 600 } = req.body;
    
    if (!process.env.GOOGLE_API_KEY) {
      return res.status(500).json({ error: "Missing GOOGLE_API_KEY on server." });
    }
    
    if (!command || typeof command !== 'string') {
      return res.status(400).json({ error: "Command string is required." });
    }

    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash"
    });

    const prompt = `
You are a drawing command processor for a collaborative whiteboard. Convert the user's natural language drawing instruction into a JSON object with the following exact format:

{
  "action": "draw",
  "shape": "circle | rectangle | line | text | house | triangle",
  "x": <number>,
  "y": <number>,
  "width": <number>,
  "height": <number>,
  "radius": <number>,
  "text": "<string>",
  "color": "<string>"
}

RULES:
- Always respond with valid JSON only, no explanation
- Map positions like "center", "top-left", "bottom-right" to approximate coordinates
- If size is not mentioned, choose reasonable defaults
- If color is not mentioned, default to "black"
- Recognize synonyms (home → house, box → rectangle, round → circle, etc.)

User command: "${command}"

Respond with ONLY the JSON object, no other text.`;
    
    const result = await model.generateContent(prompt);
    const responseText = result?.response?.text?.() || "";
    
    // Extract JSON from the response
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const drawingCommand = JSON.parse(jsonMatch[0]);
        return res.json(drawingCommand);
      } else {
        throw new Error("No JSON found in AI response");
      }
    } catch (parseError) {
      console.error("JSON parsing error:", parseError, "Response:", responseText);
      return res.status(500).json({ error: "Failed to parse AI response as JSON" });
    }
  } catch (err) {
    console.error("Drawing command processing error:", err);
    return res.status(500).json({ error: "Failed to process drawing command." });
  }
});

// Health
app.get("/api/health", (_, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 5000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ Backend running:`);
  console.log(`   Local:   http://localhost:${PORT}`);
  console.log(`   Network: http://${LAN_IP}:${PORT}`);
  console.log(`CORS allowed origins:`, FRONTEND_ORIGINS);
});
