import { defineConfig, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";

const apiProxyTarget = process.env.API_PROXY_TARGET || "http://localhost:21187";
const webHost = process.env.WEB_HOST || (process.env.LAN_ACCESS === "true" ? "0.0.0.0" : "127.0.0.1");
const webPort = Number(process.env.WEB_PORT || 21173);
const apiProxy: ProxyOptions = {
  target: apiProxyTarget,
  changeOrigin: true,
  configure(proxy) {
    proxy.on("error", (_error, _req, res) => {
      if (!res || res.headersSent) return;
      res.writeHead(503, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          error: "api_unavailable",
          message: `RDGCS API is not reachable at ${apiProxyTarget}. Start it with pnpm dev:api or pnpm dev:local.`
        })
      );
    });
  }
};

export default defineConfig({
  plugins: [react()],
  server: {
    host: webHost,
    port: webPort,
    proxy: {
      "/api": apiProxy,
      "/health": apiProxy
    }
  }
});
