import { createRoot } from "react-dom/client";
import "./mono/tokens.css";
import "./mono/bundle.css";
import "./app.css";
import { App } from "./App";

const dark = matchMedia("(prefers-color-scheme: dark)");
const sync = () => (document.documentElement.dataset.theme = dark.matches ? "dark" : "light");
sync();
dark.addEventListener("change", sync);

createRoot(document.getElementById("root")!).render(<App />);

// Production only: a service worker in dev would serve stale files while you edit.
if (import.meta.env.PROD) navigator.serviceWorker?.register("/sw.js");
