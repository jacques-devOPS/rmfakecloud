import { defineConfig} from 'vite'
import react from '@vitejs/plugin-react-swc'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

// The UI lab (public/ui-lab.html) is copied as it is; after the build, its "%LAB_BUILD%"
// becomes the build's version, the same one the app's top bar shows (#186).
function labBuild() {
  let outDir = 'dist'
  return {
    name: 'lab-build',
    configResolved(c) { outDir = c.build.outDir },
    closeBundle() {
      const f = join(outDir, 'ui-lab.html')
      if (!existsSync(f)) return
      const v = (process.env.VITE_APP_VERSION || 'dev').replace(/[^\w.\-+]/g, '')
      writeFileSync(f, readFileSync(f, 'utf8').replace('%LAB_BUILD%', v))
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
