import React, { useRef, useState } from "react";
import Whiteboard from "./components/Whiteboard";
import Toolbar from "./components/Toolbar";
import SummaryButton from "./components/SummaryButton";
import VoiceChat from "./components/VoiceChat";
import TemplateLibrary from "./components/TemplateLibrary";
import "./styles/App.css";

const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

export default function App() {
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const [color, setColor] = useState("#111111");
  const [lineWidth, setLineWidth] = useState(4);
  const [currentTool, setCurrentTool] = useState("pen");
  const [summary, setSummary] = useState("");
  const [background, setBackground] = useState("white"); // New background state
  const [busy, setBusy] = useState(false);
  const [showTemplateLibrary, setShowTemplateLibrary] = useState(false);

  // 🔑 Authentication state
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({ username: "", email: "", password: "" });
  const [authError, setAuthError] = useState("");

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError("");
    try {
      const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.msg || "Authentication failed");

      if (isLogin) {
        localStorage.setItem("token", data.token);
        setToken(data.token);
      } else {
        alert("Registration successful! Please login now.");
        setIsLogin(true);
      }
    } catch (err) {
      setAuthError(err.message);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    setToken("");
  };

  const handleToolChange = (tool) => {
    setCurrentTool(tool);
    // If image upload tool is selected, trigger file input
    if (tool === "image_upload") {
      fileInputRef.current?.click();
      // Reset to pen tool after triggering file input
      setTimeout(() => setCurrentTool("pen"), 100);
    }
  };
  const handleBackgroundChange = (bg) => setBackground(bg); // New handler for background change
  const handleUndo = () => canvasRef.current?.undo();
  const handleRedo = () => canvasRef.current?.redo();
  const handleOpenTemplateLibrary = () => setShowTemplateLibrary(true);
  const handleCloseTemplateLibrary = () => setShowTemplateLibrary(false);
  const handleTemplateSelect = (template) => {
    canvasRef.current?.loadTemplate(template);
    setShowTemplateLibrary(false);
  };

  if (!token) {
    return (
      <div className="auth-container">
        <h1>{isLogin ? "Login" : "Register"}</h1>
        <form onSubmit={handleAuth} className="auth-form">
          {!isLogin && (
            <input
              type="text"
              name="username"
              placeholder="Username"
              value={formData.username}
              onChange={handleChange}
              required
            />
          )}
          <input
            type="email"
            name="email"
            placeholder="Email"
            value={formData.email}
            onChange={handleChange}
            required
          />
          <input
            type="password"
            name="password"
            placeholder="Password"
            value={formData.password}
            onChange={handleChange}
            required
          />
          <button type="submit">{isLogin ? "Login" : "Register"}</button>
        </form>
        {authError && <p className="error">{authError}</p>}
        <p>
          {isLogin ? "Don't have an account?" : "Already registered?"}{" "}
          <button type="button" className="link-btn" onClick={() => setIsLogin(!isLogin)}>
            {isLogin ? "Register" : "Login"}
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="app__header">
        <h1>Live Collaborative Whiteboard</h1>
        <button onClick={handleLogout} className="logout-btn">Logout</button>
      </header>

      <div className="app__toolbar">
        <Toolbar
          color={color}
          onColorChange={setColor}
          lineWidth={lineWidth}
          onLineWidthChange={setLineWidth}
          canvasRef={canvasRef}
          currentTool={currentTool}
          onToolChange={handleToolChange}
          onUndo={handleUndo}
          onRedo={handleRedo}
          summary={summary}   // ✅ pass summary for PDF export
          onBackgroundChange={handleBackgroundChange} // Pass the background change handler
          onOpenTemplateLibrary={handleOpenTemplateLibrary} // Pass the template library handler
        />
        <SummaryButton
          canvasRef={canvasRef}
          apiBase={API_BASE}
          busy={busy}
          setBusy={setBusy}
          onSummary={setSummary}
        />
      </div>

      <main className="app__main">
        <Whiteboard
          currentTool={currentTool}
          ref={canvasRef}
          color={color}
          lineWidth={lineWidth}
          backendURL={API_BASE}
          background={background} // Pass the background state
          fileInputRef={fileInputRef} // Pass the file input ref
        />
        <section className="app__summary">
          <h2>Summary</h2>
          {!summary ? (
            <p className="muted">Click "Summarize Whiteboard" to generate a summary.</p>
          ) : (
            <pre className="summary__box">{summary}</pre>
          )}
        </section>
      </main>
      <VoiceChat />
      
      {/* Template Library Modal */}
      {showTemplateLibrary && (
        <TemplateLibrary
          onSelect={handleTemplateSelect}
          onClose={handleCloseTemplateLibrary}
        />
      )}
      
      {/* Hidden file input for image upload */}
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => {
          // File selection will be handled by the Whiteboard component
          // Reset the input value to allow selecting the same file again
          e.target.value = '';
        }}
      />
    </div>
  );
}
