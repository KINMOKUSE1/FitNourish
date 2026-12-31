import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@fontsource-variable/noto-sans-sc";
import "./styles.css";
import "./daily.css";
import "./practice.css";
import "./workspace.css";
import "./coach-studio.css";

createRoot(document.getElementById("root")!).render(<App />);
