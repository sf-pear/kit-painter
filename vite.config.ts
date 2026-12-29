import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./": the built page works from any folder, so GitHub Pages can serve it as it is.
export default defineConfig({ base: "./", plugins: [react()] });
