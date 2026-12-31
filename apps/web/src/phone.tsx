import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { PhonePage } from "./domains/phones";
import "@fontsource/michroma";
import "@fontsource/vt323";
import "./index.css";
import "./phone.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <PhonePage token={location.hash.slice(1)} />
  </StrictMode>,
);
