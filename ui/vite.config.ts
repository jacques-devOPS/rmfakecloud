import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { ICON } from './src/layout/icons.js'

// the icons as text, for the lab (src/layout/icons.js): made here once, so that the lab needs no React
const iconText = () => ({
  name: 'icon-text',
  resolveId: (id: string) => (id === 'virtual:icon-text' ? '\0' + id : null),
  load: (id: string) => (id === '\0virtual:icon-text' ? `export default ${JSON.stringify(Object.fromEntries(Object.entries(ICON).map(([k, I]) => [k, renderToStaticMarkup(createElement(I))])))}` : null),
})

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), iconText()],
  build: {
    rollupOptions: {
      // two pages: the app, and the UI lab (#165), which shares the layout's code with it
      input: {
        main: fileURLToPath(new URL('index.html', import.meta.url)),
        lab: fileURLToPath(new URL('ui-lab.html', import.meta.url)),
      },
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
