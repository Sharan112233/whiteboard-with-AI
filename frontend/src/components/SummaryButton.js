import React, { useState } from "react";
import "../styles/Toolbar.css";

export default function SummaryButton({ canvasRef, apiBase, busy, setBusy, onSummary }) {
  const [extraPrompt, setExtraPrompt] = useState("");

  const handleSummarize = async () => {
    if (busy) return;
    setBusy(true);
    onSummary(""); // clear previous
    try {
      const dataUrl = canvasRef.current?.toDataURL("image/png");
      if (!dataUrl) {
        onSummary("Canvas not ready.");
        setBusy(false);
        return;
      }
      const res = await fetch(`${apiBase}/api/summarize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl: dataUrl, extraPrompt })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to summarize.");
      onSummary(json.summary || "(No summary received)");
    } catch (e) {
      onSummary(`Error: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="toolbar">
      <input
        className="prompt__input"
        type="text"
        placeholder="Optional context for Gemini (e.g., 'These are sprint notes for Team A')"
        value={extraPrompt}
        onChange={(e) => setExtraPrompt(e.target.value)}
      />
      <button className="btn btn--primary" onClick={handleSummarize} disabled={busy}>
        {busy ? "Summarizing…" : "Summarize Whiteboard"}
      </button>
    </div>
  );
}
