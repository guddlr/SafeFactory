import { useSyncExternalStore } from 'react'

// 그래픽 품질: 'high' 고사양 / 'low' 저사양 (교육장 내장 그래픽 PC용).
// 저사양은 해상도 배율·실시간 천장등·그림자 맵을 낮추고, 반사 프로브·접촉 그늘·후처리·먼지·빛줄기·2K 스캔 텍스처를 끈다.
// 조명 세기·HDRI 확산광·라이트맵은 같아서 장면 색과 밝기는 그대로다.
// 우선순위: ?q=low|high → localStorage → 기본 high
const KEY = 'safebuild.quality'
const listeners = new Set()
const valid = (v) => (v === 'low' || v === 'high' ? v : null)

function initial() {
  if (typeof window === 'undefined') return 'high'
  const fromUrl = valid(new URLSearchParams(window.location.search).get('q'))
  if (fromUrl) return fromUrl
  try { return valid(window.localStorage.getItem(KEY)) ?? 'high' } catch { return 'high' }
}

let current = initial()

export const getQuality = () => current
export function setQuality(q) {
  if (!valid(q) || q === current) return
  current = q
  try { window.localStorage.setItem(KEY, q) } catch { /* private mode */ }
  listeners.forEach((fn) => fn())
}
const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
export const useQuality = () => useSyncExternalStore(subscribe, getQuality, () => 'high')
