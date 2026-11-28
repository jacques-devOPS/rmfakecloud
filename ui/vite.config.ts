import { defineConfig} from 'vite'
import react from '@vitejs/plugin-react-swc'
import { execSync } from 'node:child_process'

// Version shown in the navigation bar: APP_VERSION (set by the Docker build), else the git commit, else "dev"
function appVersion() {
  if (process.env.APP_VERSION) return process.env.APP_VERSION
  try {
    return execSync("git log -1 --format='%h · %cs'", { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'dev'
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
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
