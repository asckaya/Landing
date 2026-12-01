import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-vendor",
              test: /node_modules[/\\](?:react|react-dom|scheduler)[/\\]/,
              priority: 40,
            },
            {
              name: "motion-vendor",
              test: /node_modules[/\\](?:motion|framer-motion|motion-dom|motion-utils|@number-flow|number-flow|@sohumsuthar)[/\\]/,
              priority: 30,
            },
            {
              name: "ui-vendor",
              test: /node_modules[/\\](?:lucide-react|sonner|@tanstack|i18next|react-i18next|i18next-browser-languagedetector)[/\\]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
});
