import React, {
  useEffect,
  useImperativeHandle,
  useRef,
  forwardRef,
  useState,
} from "react";
import { io } from "socket.io-client";
import { processDrawingCommand } from "../api";
import "../styles/Whiteboard.css";

// Socket URL will be passed as backendURL prop from App component

function getDPR() {
  const dpr = window.devicePixelRatio || 1;
  return Math.min(dpr, 2);
}

const tools = {
  PEN: "pen",
  ERASER: "eraser",
  TEXT: "text",
};

const Whiteboard = forwardRef(function Whiteboard(
  { background = "white", color = "#000000", lineWidth = 4, currentTool = "pen", backendURL = "http://localhost:5000" },
  ref
) {
  const [history, setHistory] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [command, setCommand] = useState("");
  const [textElements, setTextElements] = useState([]);
  const [editingText, setEditingText] = useState(null);
  const [textInput, setTextInput] = useState("");
  const [textPosition, setTextPosition] = useState({ x: 0, y: 0 });

  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const socketRef = useRef(null);
  const isDrawing = useRef(false);
  const pointsRef = useRef([]);
  const currentStrokeId = useRef(null);

  const resizeCanvas = () => {
    const canvas = canvasRef.current;
    const parent = canvas.parentElement;
    const rect = parent.getBoundingClientRect();
    const dpr = getDPR();

    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctxRef.current = ctx;

    socketRef.current?.emit("request:init");
  };

  const drawSegment = (seg) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    ctx.save();

    if (seg.tool === tools.ERASER) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = seg.color;
    }

    ctx.lineWidth = seg.width;
    ctx.beginPath();
    ctx.moveTo(seg.from.x, seg.from.y);
    ctx.lineTo(seg.to.x, seg.to.y);
    ctx.stroke();
    ctx.restore();
  };

  const loadTemplate = (template) => {
    const ctx = ctxRef.current;
    if (!ctx) return;

    // Clear the canvas before loading a new template
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    // Load the selected template
    if (template.type === "grid") {
      drawGrid(template.data);
    } else if (template.type === "flowchart") {
      drawFlowchart(template.data);
    } else if (template.type === "mindmap") {
      drawMindMap(template.data);
    } else if (template.type === "kanban") {
      drawKanban(template.data);
    }

    // Add template loading to history for undo/redo
    const templateAction = {
      id: `template-${Date.now()}`,
      type: 'template',
      template: template,
      timestamp: Date.now()
    };
    
    setHistory((prev) => [...prev, templateAction]);
    setRedoStack([]);
  };

  const drawGrid = (data) => {
    const ctx = ctxRef.current;
    ctx.fillStyle = data.backgroundColor;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.strokeStyle = data.lineColor;
    ctx.lineWidth = 1;

    for (let x = 0; x < ctx.canvas.width; x += data.spacing) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ctx.canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < ctx.canvas.height; y += data.spacing) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ctx.canvas.width, y);
      ctx.stroke();
    }
  };

  const drawFlowchart = (data) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    const canvasWidth = ctx.canvas.width;
    const canvasHeight = ctx.canvas.height;
    
    // Draw flowchart elements
    ctx.save();
    ctx.strokeStyle = "#333333";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.font = "16px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    
    // Start node
    ctx.beginPath();
    ctx.ellipse(canvasWidth * 0.3, canvasHeight * 0.3, 40, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#000000";
    ctx.fillText("Start", canvasWidth * 0.3, canvasHeight * 0.3);
    
    // Process node
    ctx.beginPath();
    ctx.rect(canvasWidth * 0.3 - 50, canvasHeight * 0.5 - 20, 100, 40);
    ctx.fill();
    ctx.stroke();
    ctx.fillText("Process", canvasWidth * 0.3, canvasHeight * 0.5);
    
    // End node
    ctx.beginPath();
    ctx.ellipse(canvasWidth * 0.3, canvasHeight * 0.7, 40, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillText("End", canvasWidth * 0.3, canvasHeight * 0.7);
    
    // Connector lines
    ctx.beginPath();
    ctx.moveTo(canvasWidth * 0.3, canvasHeight * 0.3 + 30);
    ctx.lineTo(canvasWidth * 0.3, canvasHeight * 0.5 - 20);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(canvasWidth * 0.3, canvasHeight * 0.5 + 20);
    ctx.lineTo(canvasWidth * 0.3, canvasHeight * 0.7 - 30);
    ctx.stroke();
    
    ctx.restore();
  };

  const drawMindMap = (data) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    const canvasWidth = ctx.canvas.width;
    const canvasHeight = ctx.canvas.height;
    
    ctx.save();
    ctx.strokeStyle = "#4CAF50";
    ctx.fillStyle = "#E8F5E8";
    ctx.lineWidth = 3;
    ctx.font = "18px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    
    // Central idea
    ctx.beginPath();
    ctx.arc(canvasWidth * 0.5, canvasHeight * 0.5, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#000000";
    ctx.fillText(data?.centralIdea || "Main Idea", canvasWidth * 0.5, canvasHeight * 0.5);
    
    // Branches
    const branches = data?.branches || ["Branch 1", "Branch 2", "Branch 3"];
    const angleStep = (Math.PI * 2) / branches.length;
    
    branches.forEach((branch, index) => {
      const angle = index * angleStep;
      const x = canvasWidth * 0.5 + Math.cos(angle) * 150;
      const y = canvasHeight * 0.5 + Math.sin(angle) * 150;
      
      // Branch line
      ctx.beginPath();
      ctx.moveTo(canvasWidth * 0.5, canvasHeight * 0.5);
      ctx.lineTo(x, y);
      ctx.stroke();
      
      // Branch node
      ctx.beginPath();
      ctx.arc(x, y, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#000000";
      ctx.fillText(branch, x, y);
    });
    
    ctx.restore();
  };

  const drawKanban = (data) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    const canvasWidth = ctx.canvas.width;
    const canvasHeight = ctx.canvas.height;
    
    ctx.save();
    ctx.strokeStyle = "#666666";
    ctx.fillStyle = "#f8f9fa";
    ctx.lineWidth = 2;
    ctx.font = "16px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    
    const columns = data?.columns || ["To Do", "In Progress", "Done"];
    const columnWidth = canvasWidth / columns.length;
    
    columns.forEach((column, index) => {
      const x = index * columnWidth;
      
      // Column background
      ctx.fillStyle = index % 2 === 0 ? "#f8f9fa" : "#e9ecef";
      ctx.fillRect(x, 0, columnWidth, canvasHeight);
      
      // Column border
      ctx.strokeRect(x, 0, columnWidth, canvasHeight);
      
      // Column header
      ctx.fillStyle = "#495057";
      ctx.fillText(column, x + columnWidth / 2, 30);
      
      // Sample cards
      const cards = ["Task 1", "Task 2", "Task 3"];
      cards.forEach((card, cardIndex) => {
        const cardY = 60 + cardIndex * 70;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x + 10, cardY, columnWidth - 20, 60);
        ctx.strokeRect(x + 10, cardY, columnWidth - 20, 60);
        ctx.fillStyle = "#000000";
        ctx.fillText(card, x + columnWidth / 2, cardY + 30);
      });
    });
    
    ctx.restore();
  };

  const drawBackground = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;

    ctx.save();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    if (background === "grid") {
      ctx.fillStyle = "#f0f0f0";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.strokeStyle = "#d0d0d0";
      ctx.lineWidth = 1;
      for (let x = 0; x < ctx.canvas.width; x += 20) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ctx.canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < ctx.canvas.height; y += 20) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(ctx.canvas.width, y);
        ctx.stroke();
      }
    } else if (background === "blackboard") {
      ctx.fillStyle = "#2c3e50";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    } else if (background === "paper") {
      ctx.fillStyle = "#ecf0f1";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    }

    ctx.restore();
  };

  const redrawAll = (strokes = []) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    drawBackground();
    ctx.save();
    ctx.scale(1, 1);
    strokes.forEach((s) => {
      for (let i = 1; i < s.points.length; i++) {
        drawSegment({
          from: s.points[i - 1],
          to: s.points[i],
          color: s.color,
          width: s.width,
          tool: s.tool,
        });
      }
    });
    ctx.restore();
  };

  useEffect(() => {
    const socket = io(backendURL, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("init", ({ strokes }) => {
      redrawAll(strokes);
    });

    socket.on("draw", ({ segment }) => {
      drawSegment(segment);
    });

    socket.on("clear", () => {
      const ctx = ctxRef.current;
      if (ctx) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  useEffect(() => {
    const onResize = () => resizeCanvas();
    resizeCanvas();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const startStroke = (x, y) => {
    isDrawing.current = true;
    pointsRef.current = [{ x, y }];
    currentStrokeId.current = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  };

  const extendStroke = (x, y) => {
    if (!isDrawing.current) return;
    const pts = pointsRef.current;
    const prev = pts[pts.length - 1];
    const next = { x, y };
    pts.push(next);

    const segment = {
      from: prev,
      to: next,
      color,
      width: currentTool === tools.ERASER ? 20 : lineWidth,
      tool: currentTool,
      strokeId: currentStrokeId.current,
    };

    drawSegment(segment);
    socketRef.current.emit("draw", { segment });
  };

  const endStroke = () => {
    if (!isDrawing.current) return;
    isDrawing.current = false;
    const stroke = {
      id: currentStrokeId.current,
      points: [...pointsRef.current],
      color,
      width: currentTool === tools.ERASER ? 20 : lineWidth,
      tool: currentTool,
    };
    pointsRef.current = [];
    currentStrokeId.current = null;

    setHistory((prev) => [...prev, stroke]);
    setRedoStack([]);
    socketRef.current.emit("stroke:complete", stroke);
  };

  const undo = () => {
    if (history.length === 0) return;
    const lastAction = history[history.length - 1];
    setRedoStack((prev) => [...prev, lastAction]);
    setHistory((prev) => prev.slice(0, -1));
    
    // Redraw everything except the last action
    redrawAll(history.slice(0, -1));
  };

  const redo = () => {
    if (redoStack.length === 0) return;
    const lastRedoAction = redoStack[redoStack.length - 1];
    setHistory((prev) => [...prev, lastRedoAction]);
    setRedoStack((prev) => prev.slice(0, -1));
    
    // Redraw everything including the redone action
    redrawAll([...history, lastRedoAction]);
  };

  useImperativeHandle(ref, () => ({
    clear: () => {
      const ctx = ctxRef.current;
      if (!ctx) return;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      socketRef.current.emit("clear");
    },
    toDataURL: (type = "image/png", quality) => {
      const canvas = canvasRef.current;
      const exportCanvas = document.createElement("canvas");
      exportCanvas.width = canvas.clientWidth;
      exportCanvas.height = canvas.clientHeight;
      const ectx = exportCanvas.getContext("2d");
      ectx.drawImage(canvas, 0, 0, exportCanvas.width, exportCanvas.height);
      return exportCanvas.toDataURL(type, quality);
    },
    undo,
    redo,
    loadTemplate, // Expose loadTemplate method
  }));

  useEffect(() => {
    if (ctxRef.current) {
      drawBackground();
      redrawAll(history);
    }
  }, [background]);

  useEffect(() => {
    const canvas = canvasRef.current;

    const onDown = (e) => {
      e.preventDefault();
      const { x, y } = getPos(e);
      
      if (currentTool === tools.TEXT) {
        // Start text editing at clicked position
        setTextPosition({ x, y });
        setTextInput("");
        setEditingText(null);
      } else {
        startStroke(x, y);
      }
    };

    const onMove = (e) => {
      if (!isDrawing.current) return;
      const { x, y } = getPos(e);
      extendStroke(x, y);
    };

    const onUp = (e) => {
      e.preventDefault();
      endStroke();
    };

    canvas.addEventListener("mousedown", onDown);
    canvas.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);

    canvas.addEventListener("touchstart", onDown, { passive: false });
    canvas.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onUp, { passive: false });

    return () => {
      canvas.removeEventListener("mousedown", onDown);
      canvas.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      canvas.removeEventListener("touchstart", onDown);
      canvas.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
    };
  }, [color, lineWidth, currentTool]);

  const handleCommandInput = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      parseCommand(command);
      setCommand("");
    }
  };

  const parseCommand = async (cmd) => {
    const trimmedCmd = cmd.trim();
    if (!trimmedCmd) return;
    
    try {
      const canvas = canvasRef.current;
      const canvasWidth = canvas.width / (window.devicePixelRatio || 1);
      const canvasHeight = canvas.height / (window.devicePixelRatio || 1);
      
      const drawingCommand = await processDrawingCommand(trimmedCmd, canvasWidth, canvasHeight);
      
      if (drawingCommand.error) {
        console.error("AI processing error:", drawingCommand.error);
        return;
      }
      
      executeDrawingCommand(drawingCommand);
      
    } catch (error) {
      console.error("Failed to process drawing command:", error);
    }
  };

  const executeDrawingCommand = (command) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    ctx.save();
    
    ctx.strokeStyle = command.color || color;
    ctx.fillStyle = command.color || color;
    ctx.lineWidth = command.shape === "line" ? (command.width || lineWidth) : lineWidth;
    
    switch (command.shape) {
      case "circle":
        drawCircle(command);
        break;
      case "rectangle":
        drawRectangle(command);
        break;
      case "line":
        drawLine(command);
        break;
      case "text":
        drawText(command);
        break;
      case "house":
        drawHouse(command);
        break;
      case "triangle":
        drawTriangle(command);
        break;
      default:
        console.warn("Unknown shape:", command.shape);
    }
    
    ctx.restore();
  };

  const drawCircle = (command) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    ctx.beginPath();
    ctx.arc(
      command.x || 400, 
      command.y || 300, 
      command.radius || 50, 
      0, 
      Math.PI * 2
    );
    ctx.stroke();
  };

  const drawRectangle = (command) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    ctx.beginPath();
    ctx.rect(
      command.x || 350, 
      command.y || 250, 
      command.width || 100, 
      command.height || 100
    );
    ctx.stroke();
  };

  const drawLine = (command) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    ctx.beginPath();
    ctx.moveTo(command.x || 300, command.y || 300);
    ctx.lineTo(
      (command.x || 300) + (command.width || 200),
      (command.y || 300) + (command.height || 0)
    );
    ctx.stroke();
  };

  const drawText = (command) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    ctx.font = "20px Arial";
    ctx.fillText(command.text || "Hello", command.x || 400, command.y || 300);
  };

  const drawHouse = (command) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    const x = command.x || 350;
    const y = command.y || 250;
    const width = command.width || 120;
    const height = command.height || 100;
    
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(x - 10, y);
    ctx.lineTo(x + width / 2, y - 40);
    ctx.lineTo(x + width + 10, y);
    ctx.closePath();
    ctx.stroke();
    
    ctx.beginPath();
    ctx.rect(x + width / 2 - 15, y + height - 40, 30, 40);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.rect(x + 20, y + 20, 30, 30);
    ctx.stroke();
  };

  const drawTriangle = (command) => {
    const ctx = ctxRef.current;
    if (!ctx) return;
    
    const x = command.x || 400;
    const y = command.y || 250;
    const width = command.width || 100;
    const height = command.height || 100;
    
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + width, y + height);
    ctx.lineTo(x - width, y + height);
    ctx.closePath();
    ctx.stroke();
  };

  const handleTextInputKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addTextElement();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setTextInput("");
      setEditingText(null);
    }
  };

  const addTextElement = () => {
    if (!textInput.trim()) {
      setTextInput("");
      setEditingText(null);
      return;
    }

    const newTextElement = {
      id: Date.now().toString(),
      text: textInput,
      x: textPosition.x,
      y: textPosition.y,
      color: color,
      fontSize: 20,
    };

    setTextElements(prev => [...prev, newTextElement]);
    setTextInput("");
    setEditingText(null);
    
    // Redraw to show the new text
    redrawAll(history);
    drawTextElements();
  };

  const drawTextElements = () => {
    const ctx = ctxRef.current;
    if (!ctx) return;

    ctx.save();
    textElements.forEach(textElement => {
      ctx.font = `${textElement.fontSize}px Arial`;
      ctx.fillStyle = textElement.color;
      ctx.fillText(textElement.text, textElement.x, textElement.y);
    });
    ctx.restore();
  };

  useEffect(() => {
    if (ctxRef.current) {
      drawBackground();
      redrawAll(history);
      drawTextElements();
    }
  }, [background, textElements]);

  const getBackgroundClass = () => {
    switch (background) {
      case "grid":
        return "grid-bg";
      case "blackboard":
        return "blackboard-bg";
      case "paper":
        return "paper-bg";
      case "white":
      default:
        return "white-bg";
    }
  };

  return (
    <div className={`whiteboard__container ${getBackgroundClass()}`}>
      <input
        type="text"
        value={command}
        onChange={(e) => setCommand(e.target.value)}
        onKeyDown={handleCommandInput}
        placeholder="Type a command (e.g., 'draw a circle')..."
        className="command-input"
      />
      
      {currentTool === tools.TEXT && textPosition && (
        <input
          type="text"
          value={textInput}
          onChange={(e) => setTextInput(e.target.value)}
          onKeyDown={handleTextInputKeyDown}
          placeholder="Type your text..."
          className="text-input"
          style={{
            position: 'absolute',
            left: `${textPosition.x}px`,
            top: `${textPosition.y}px`,
            zIndex: 10,
          }}
          autoFocus
        />
      )}
      
      <canvas ref={canvasRef} className="whiteboard__canvas" />
    </div>
  );
});

export default Whiteboard;
