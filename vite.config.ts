import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";

const version = pkg.version;
/** When this copy of the app was built: what tells one published version from the next. */
const built = new Date().toISOString();

/** version.json beside the page: what the app reads to see whether a newer one is published. */
const versionFile = (): Plugin => {
  const body = JSON.stringify({ version, built });
  return {
    name: "version-file",
    configureServer(server) {
      // Node's own types aren't installed here, so the request and the answer are named by what is used of them.
      server.middlewares.use((req: unknown, res: unknown, next: () => void) => {
        if ((req as { url?: string }).url?.split("?")[0] !== "/version.json") return next();
        const out = res as { setHeader: (name: string, value: string) => void; end: (body: string) => void };
        out.setHeader("Content-Type", "application/json");
        out.end(body);
      });
    },
    generateBundle() { this.emitFile({ type: "asset", fileName: "version.json", source: body }); },
  };
};

// base "./": the built page works from any folder, so GitHub Pages can serve it as it is.
export default defineConfig({ base: "./", plugins: [react(), versionFile()], define: { __VERSION__: JSON.stringify(version), __BUILT__: JSON.stringify(built) } });
