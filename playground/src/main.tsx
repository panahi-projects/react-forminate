import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "react-forminate/style.css";
import "react-forminate/extras.css";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
