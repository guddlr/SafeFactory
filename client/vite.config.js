import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

// 개발 중에만: 녹화한 사고 영상(mp4)을 받아 public/videos/cutscenes/<id>.mp4 로 저장하고 목록(src/cutsceneVideos.json)을 갱신
function saveCutscenes() {
  const dir = fileURLToPath(new URL('./public/videos/cutscenes/', import.meta.url))
  const list = fileURLToPath(new URL('./src/cutsceneVideos.json', import.meta.url))
  return {
    name: 'save-cutscenes',
    configureServer(server) {
      server.middlewares.use('/__save-cutscene', (req, res) => {
        const id = new URL(req.url, 'http://x').searchParams.get('id') ?? ''
        if (req.method !== 'POST' || !/^s\d{2}$/.test(id)) { res.statusCode = 400; return res.end('bad') }
        const chunks = []
        req.on('data', c => chunks.push(c))
        req.on('end', () => {
          mkdirSync(dir, { recursive: true })
          writeFileSync(dir + id + '.mp4', Buffer.concat(chunks))
          let ids = []; try { ids = JSON.parse(readFileSync(list, 'utf8')) } catch {}
          writeFileSync(list, JSON.stringify([...new Set([...ids, id])].sort()) + String.fromCharCode(10))
          res.end('ok')
        })
      })
    },
  }
}

// shared/ (장면 명세 예시)를 import 하기 위해 상위 폴더 접근 허용
export default defineConfig({
  plugins: [react(), saveCutscenes()],
  // Keep application prebundles separate from standalone asset-export tools.
  cacheDir: 'node_modules/.vite-app',
  optimizeDeps: { entries: ['index.html', 'review.html', 'report.html'] },
  build: { rollupOptions: { input: {
    main: fileURLToPath(new URL('./index.html', import.meta.url)),
    review: fileURLToPath(new URL('./review.html', import.meta.url)),
    report: fileURLToPath(new URL('./report.html', import.meta.url)),
    palette: fileURLToPath(new URL('./palette-preview.html', import.meta.url)),
  } } },
  // 5175 고정: 다른 프로그램이 포트를 쓰고 있으면 다른 포트로 몰래 옮기지 않고 바로 오류로 알림
  server: { port: 5175, strictPort: true, fs: { allow: ['..'] }, proxy: { '/api': 'http://127.0.0.1:8000' } },
})
