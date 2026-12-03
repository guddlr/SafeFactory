import { useSyncExternalStore } from 'react'

// 그래픽 품질: 'high' (후처리·HDRI·스캔 텍스처·대기 효과) / 'low' (교육장 저사양 PC용).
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
