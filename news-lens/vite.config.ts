import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The app is served by the Qualiteknik site at /lens (Next redirects /lens/ to /lens, so the app is scoped
// without the slash, like the pothole app). The build goes straight into the site's public/ folder.
export default defineConfig({
  base: "/lens/",
  plugins: [react()],
  build: {
    outDir: "../public/lens",
    emptyOutDir: true,
    target: "es2020",
    assetsDir: "assets",
    sourcemap: false,
    rollupOptions: {
      // Libraries change rarely: separate files stay cached on the phone across app releases.
      output: { manualChunks: { react: ["react", "react-dom"], supabase: ["@supabase/supabase-js"] } },
    },
  },
});
