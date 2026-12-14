import { defineConfig, type Plugin, type ResolvedConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

// The UI lab (public/ui-lab.html) is copied as it is; after the build, its "%LAB_BUILD%"
// becomes the build's version, the same one the app's top bar shows (#186).
// The version is written as text (HTML-escaped), so it shows as the app's top bar shows it.
const escapeHTML = (v: string) => v.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
function labBuild(): Plugin {
  let outDir = 'dist'
  return {
    name: 'lab-build',
    configResolved(c: ResolvedConfig) { outDir = resolve(c.root, c.build.outDir) },
    closeBundle() {
      const f = resolve(outDir, 'ui-lab.html')
      if (!existsSync(f)) return
      const v = escapeHTML(process.env.VITE_APP_VERSION || 'dev')
      writeFileSync(f, readFileSync(f, 'utf8').replace('%LAB_BUILD%', () => v))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), labBuild()],
  build: {
    rollupOptions: {
      // external:["pdfjs-dist"],
      output: {
        manualChunks: function (id) {
          // console.log(id);
          if (id.includes("node_modules")) {
            if (id.includes("pdf")) return "pdf";
            if (id.includes("react")) return "react";
            return "vendor";
          }
        },
      },
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: "modern-compiler",
        silenceDeprecations: [
          "mixed-decls",
          "color-functions",
          "global-builtin",
          "import",
        ],
      },
    },
  },
  server: {
	open: true,
	port: 3001,
    proxy: {
      "/ui/api": {
		target: "http://localhost:3000",
		changeOrigin: true
	  }
    },
  },
});
