// Prefer the project environment; avoid Windows Store execution aliases.
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const local = fileURLToPath(new URL(process.platform === 'win32' ? '../.venv/Scripts/python.exe' : '../.venv/bin/python', import.meta.url))
const python = existsSync(local) ? local : process.platform === 'win32' ? 'py' : 'python3'
const result = spawnSync(python, process.argv.slice(2), { cwd: root, stdio: 'inherit' })
if (result.error) console.error('Python 실행 실패: Python 3.12 이상을 설치하고 프로젝트 .venv를 준비하세요.')
process.exit(result.status ?? 1)
