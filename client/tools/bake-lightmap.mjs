// 공장 라이트맵 다시 굽기: npm run bake:lightmap [-- 샘플수]
// 1) 굽기용 장면(OBJ+JSON) 내보내기  2) Blender(Cycles)로 간접광 굽기 → public/lightmaps
// Blender 위치: 환경변수 BLENDER, 없으면 Program Files 의 최신 Blender
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const client = fileURLToPath(new URL('..', import.meta.url))
const root = path.resolve(client, '..')
const work = path.join(root, 'output', 'lightmap_work')
const samples = process.argv[2] ?? '256'

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER
  const base = 'C:/Program Files/Blender Foundation'
  if (existsSync(base)) {
    const versions = readdirSync(base).filter((d) => existsSync(path.join(base, d, 'blender.exe')))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
    if (versions.length) return path.join(base, versions[0], 'blender.exe')
  }
  return 'blender'
}

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: client })
  if (r.status !== 0) { console.error(`failed: ${cmd}`); process.exit(r.status ?? 1) }
}
run(process.execPath, [path.join(client, 'tools', 'export-lightmap-scene.mjs'), work])
run(findBlender(), ['-b', '--factory-startup', '--python', path.join(root, 'tools', '3d', 'bake_factory_lightmap.py'), '--', work, path.join(client, 'public', 'lightmaps'), samples])
