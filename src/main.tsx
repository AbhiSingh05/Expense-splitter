import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

if (import.meta.env.PROD && import.meta.env.MODE !== "single" && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => { /* the app still works online */ });
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
