
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  nitro: {
    preset: "node-server",
  },

  vite: {
    server: {
      host: "0.0.0.0",
      port: 8080,
      strictPort: true,
      allowedHosts: [
        "unitycredit.in",
        "www.unitycredit.in",
        "api.unitycredit.in",
        "apps.unitycredit.in",
      ],
      proxy: {
        "/api": {
          target: "http://localhost:4000",
          changeOrigin: true,
        },
      },
    },
  },

  tanstackStart: {
    server: {
      entry: "server",
    },
  },
});

