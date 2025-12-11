import React from "react";
import "../styles/TemplateLibrary.css";

const templates = [
  { 
    id: 1, 
    name: "Basic Grid", 
    type: "grid", 
    data: { backgroundColor: "#ffffff", lineColor: "#d0d0d0", spacing: 20 } 
  },
  { 
    id: 2, 
    name: "Dot Grid", 
    type: "grid", 
    data: { backgroundColor: "#ffffff", lineColor: "#d0d0d0", spacing: 10 } 
  },
  { 
    id: 3, 
    name: "Flowchart", 
    type: "flowchart", 
    data: { elements: [{ id: 'start', label: 'Start' }, { id: 'end', label: 'End' }] } 
  },
  { 
    id: 4, 
    name: "Mind Map", 
    type: "mindmap", 
    data: { centralIdea: "Main Idea", branches: ["Branch 1", "Branch 2"] } 
  },
  { 
    id: 5, 
    name: "Kanban Board", 
    type: "kanban", 
    data: { columns: ["To Do", "In Progress", "Done"] } 
  },
];

const TemplateLibrary = ({ onSelect, onClose }) => {
  return (
    <div className="template-library">
      <h2>Select a Template</h2>
      <button className="close-button" onClick={onClose}>Close</button>
      <ul>
        {templates.map((template) => (
          <li key={template.id}>
            <button onClick={() => onSelect(template)}>{template.name}</button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default TemplateLibrary;
