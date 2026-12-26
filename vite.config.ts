import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// The production build is served from https://<user>.github.io/MAX_Tennis_Game/,
// so assets need that prefix. On localhost the dev server serves from the root.
// `vite preview` serves that same build, so it needs the prefix too.
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/MAX_Tennis_Game/' : '/',
  plugins: [react()],
}))
