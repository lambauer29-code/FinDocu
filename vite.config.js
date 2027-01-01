import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// v1.8.0: eigener JSX-Einstieg (src/aicon) – ersetzt im Stil „Apple“ Emojis am Textanfang durch Linien-Symbole.
export default defineConfig({
  plugins: [react({ jsxImportSource: "findocu-aicon" })],
  resolve: { alias: { "findocu-aicon": fileURLToPath(new URL("./src/aicon", import.meta.url)) } },
});
