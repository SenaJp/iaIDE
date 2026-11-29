import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'

/** Vite reads each html page from disk on every request; serve each page's first copy so a reload brings no edits. */
export function freezeIndexHtml(): Plugin {
  const frozen = new Map<string, string>()
  return {
    name: 'freeze-index-html',
    transformIndexHtml: {
      order: 'pre',
      handler: (html, ctx) => {
        if (!frozen.has(ctx.filename)) frozen.set(ctx.filename, html)
        return frozen.get(ctx.filename)!
      }
    }
  }
}

export default defineConfig({
  main: {
    resolve: { alias: { '@shared': resolve('src/shared') } }
  },
  preload: {
    resolve: { alias: { '@shared': resolve('src/shared') } }
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [freezeIndexHtml(), react(), tailwindcss()],
    // Second page: the phone client served by remote access (src/main/services/remote).
    build: { rollupOptions: { input: { index: resolve('src/renderer/index.html'), remote: resolve('src/renderer/remote.html') } } },
    // No hot reload: edits reach the running app only after `npm run dev` restarts (the app is used while it is being changed).
    server: { hmr: false, watch: null }
  }
})
