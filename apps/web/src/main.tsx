import { createRoot } from "react-dom/client";
import { App } from "./app";
import "./styles.css";
import "./instrument.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing app root");
createRoot(root).render(<App />);
