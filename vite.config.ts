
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
      fs: {
        // Preserve Vite's default exclusions and keep private API storage out of the dev server.
        deny: [".env", ".env.*", "*.{crt,pem,key,p12,pfx,cer,der}", ".npmrc", ".yarnrc.yml", "**/.git/**",
          "**/uploads/**", "**/backups/**", "**/savings-schema-*.sql"],
      },
      allowedHosts: [
        "unitycredit.in",
        "www.unitycredit.in",
        "api.unitycredit.in",
        "apps.unitycredit.in",
        "unity.digitalcrowdtech.in",
        "https://api.unitycredit.in/api",
      ],
      proxy: {
        "/api": {
          target: "http://localhost:4000",
          changeOrigin: true,
        },
      },
    },
    environments: {
      client: {
        build: {
          rollupOptions: {
            output: {
              chunkFileNames: (chunkInfo) => {
                const safeName = chunkInfo.name.replace(/api/gi, "svc");
                return `assets/${safeName}-[hash].js`;
              },
              manualChunks: (id) => {
                if (id.includes("node_modules/jspdf")) return "vendor-jspdf";
                if (id.includes("node_modules/html2canvas")) return "vendor-html2canvas";
                if (id.includes("node_modules/recharts")) return "vendor-recharts";
                return undefined;
              },
            },
          },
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

