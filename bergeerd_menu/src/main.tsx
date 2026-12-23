import { createRoot } from "react-dom/client";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/700.css";
import App from "./App.tsx";
import "./index.css";
import "./seasonal/christmas/christmas.css";

createRoot(document.getElementById("root")!).render(<App />);
