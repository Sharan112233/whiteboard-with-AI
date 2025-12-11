import React from "react";
import "../styles/Toolbar.css";
import { jsPDF } from "jspdf";

export default function Toolbar({
  color,
  onColorChange,
  lineWidth,
  onLineWidthChange,
  canvasRef,
  currentTool,
  onToolChange,
  onUndo,
  onRedo,
  summary, // ✅ now available
  onBackgroundChange, // New prop for background change
  onOpenTemplateLibrary, // New prop for template library
}) {
  const tools = {
    PEN: "pen",
    ERASER: "eraser",
    TEXT: "text",
    IMAGE_UPLOAD: "image_upload",
    TEMPLATE: "template",
  };

  const exportPNG = () => {
    const dataUrl = canvasRef.current?.toDataURL("image/png");
    if (!dataUrl) return;
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = "whiteboard.png";
    link.click();
  };

  const exportPDF = () => {
    const dataUrl = canvasRef.current?.toDataURL("image/png");
    if (!dataUrl) return;

    const pdf = new jsPDF("p", "mm", "a4");
    const pageWidth = pdf.internal.pageSize.getWidth();
    const imgProps = pdf.getImageProperties(dataUrl);
    const imgWidth = pageWidth - 20;
    const imgHeight = (imgProps.height * imgWidth) / imgProps.width;

    // Add image
    pdf.addImage(dataUrl, "PNG", 10, 10, imgWidth, imgHeight);

    // Add summary text below
    pdf.setFontSize(12);
    pdf.text("Summary:", 10, imgHeight + 25);
    pdf.setFont("courier", "normal");
    const splitSummary = pdf.splitTextToSize(summary || "No summary available.", pageWidth - 20);
    pdf.text(splitSummary, 10, imgHeight + 35);

    pdf.save("whiteboard.pdf");
  };

  return (
    <div className="toolbar">
      {/* Tool Selection */}
      <div className="toolbar__group">
        <button
          className={`btn ${currentTool === tools.PEN ? "btn--primary" : "btn--ghost"}`}
          onClick={() => onToolChange(tools.PEN)}
          title="Pen Tool"
        >
          ✏️
        </button>
        <button
          className={`btn ${currentTool === tools.ERASER ? "btn--primary" : "btn--ghost"}`}
          onClick={() => onToolChange(tools.ERASER)}
          title="Eraser Tool"
        >
          🧽
        </button>
        <button
          className={`btn ${currentTool === tools.TEXT ? "btn--primary" : "btn--ghost"}`}
          onClick={() => onToolChange(tools.TEXT)}
          title="Text Tool"
        >
          T
        </button>
        <button
          className={`btn ${currentTool === tools.IMAGE_UPLOAD ? "btn--primary" : "btn--ghost"}`}
          onClick={() => onToolChange(tools.IMAGE_UPLOAD)}
          title="Upload Image to Sketch"
        >
          🖼️
        </button>
        <button
          className={`btn ${currentTool === tools.TEMPLATE ? "btn--primary" : "btn--ghost"}`}
          onClick={onOpenTemplateLibrary}
          title="Template Library"
        >
          📋
        </button>
      </div>

      {/* Color Picker */}
      <div className="toolbar__group">
        <label className="toolbar__label">Color</label>
        <input type="color" value={color} onChange={(e) => onColorChange(e.target.value)} />
      </div>

      {/* Line Width */}
      <div className="toolbar__group">
        <label className="toolbar__label">Line Width</label>
        <input
          type="range"
          min="1"
          max="30"
          value={lineWidth}
          onChange={(e) => onLineWidthChange(parseInt(e.target.value, 10))}
        />
        <span className="toolbar__value">{lineWidth}px</span>
      </div>

      <div className="toolbar__spacer" />

      {/* Undo/Redo */}
      <div className="toolbar__group">
        <button className="btn btn--ghost" onClick={onUndo} title="Undo">↩️</button>
        <button className="btn btn--ghost" onClick={onRedo} title="Redo">↪️</button>
      </div>

      {/* Clear */}
      <button
        className="btn btn--ghost"
        onClick={() => canvasRef.current?.clear()}
        title="Clear for everyone"
      >
        Clear Board
      </button>

      {/* Background Selection */}
      <div className="toolbar__group">
        <label className="toolbar__label">Background</label>
        <select onChange={(e) => onBackgroundChange(e.target.value)} defaultValue="white">
          <option value="white">White</option>
          <option value="grid">Grid</option>
          <option value="blackboard">Blackboard</option>
          <option value="paper">Paper</option>
        </select>
      </div>

      {/* Export */}
      <div className="toolbar__group">
        <button className="btn btn--ghost" onClick={exportPNG}>Export PNG</button>
        <button className="btn btn--ghost" onClick={exportPDF}>Export PDF</button>
      </div>
    </div>
  );
}
