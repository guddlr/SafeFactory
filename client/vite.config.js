import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// shared/ (장면 명세 예시)를 import 하기 위해 상위 폴더 접근 허용
export default defineConfig({
  plugins: [react()],
  // Keep application prebundles separate from standalone asset-export tools.
  cacheDir: 'node_modules/.vite-app',
  optimizeDeps: { entries: ['index.html', 'review.html'] },
  build: { rollupOptions: { input: {
    main: fileURLToPath(new URL('./index.html', import.meta.url)),
    review: fileURLToPath(new URL('./review.html', import.meta.url)),
  } } },
  server: { fs: { allow: ['..'] }, proxy: { '/api': 'http://127.0.0.1:8000' } },
})
