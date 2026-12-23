import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@fontsource-variable/noto-sans-sc";
import "@fontsource-variable/rethink-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./styles.css";
import "./workspace/design.css";
import "./workspace/modules.css";
createRoot(document.getElementById("root")!).render(<App />);
