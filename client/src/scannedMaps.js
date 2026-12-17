import { getQuality } from './quality.js'
import { CanvasTexture, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, TextureLoader } from 'three'

// Poly Haven(CC0) 스캔 PBR 텍스처 (public/textures, CREDITS.md 참고).
// 스캔 원본의 색(낡은 콘크리트의 갈색 등)은 장면 색 설계를 깨므로 쓰지 않고,
// 밝기 변화만 '디테일' 회색 맵으로 뽑아 재질 고유색에 곱한다. 노멀·거칠기 맵은 원본 그대로.
const SETS = {
  floor: { file: 'floor', detail: 0.12 },
  wall: { file: 'wall', detail: 0.42 },
  concrete: { file: 'concrete', detail: 0.7 },
}
const cache = new Map()

function detailTexture(url, strength) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const tex = new CanvasTexture(canvas)
  tex.colorSpace = SRGBColorSpace
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas')
    c.width = img.width; c.height = img.height
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(img, 0, 0)
    const data = ctx.getImageData(0, 0, c.width, c.height)
    const px = data.data
    let sum = 0
    for (let i = 0; i < px.length; i += 4) sum += px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722
    const mean = Math.max(1, sum / (px.length / 4))
    for (let i = 0; i < px.length; i += 4) {
      const l = (px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722) / mean
      const v = Math.max(0, Math.min(255, Math.round(236 * (1 + (l - 1) * strength))))
      px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255
    }
    ctx.putImageData(data, 0, 0)
    tex.image = c
    tex.needsUpdate = true
  }
  img.src = url
  return tex
}

/** kind 의 스캔 맵 { map, normalMap, roughnessMap } — 브라우저·고품질에서만, 아니면 null */
export function scannedMaps(kind) {
  const set = SETS[kind]
  if (!set || typeof document === 'undefined' || getQuality() !== 'high') return null // 저사양은 절차 텍스처만
  if (cache.has(kind)) return cache.get(kind)
  const loader = new TextureLoader()
  const base = `/textures/${set.file}`
  const out = {
    map: detailTexture(`${base}_diff.jpg`, set.detail),
    normalMap: loader.load(`${base}_nor.jpg`),
    roughnessMap: loader.load(`${base}_rough.jpg`),
  }
  for (const t of Object.values(out)) {
    t.wrapS = t.wrapT = RepeatWrapping
    t.minFilter = LinearMipmapLinearFilter
    t.anisotropy = 8
  }
  cache.set(kind, out)
  return out
}
