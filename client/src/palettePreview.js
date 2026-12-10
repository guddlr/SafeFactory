const previews = document.querySelector('.previews')
const surface = document.querySelector('#surface')
const accent = document.querySelector('#accent')
const font = document.querySelector('#font')
const families = {
  serif: '"Noto Serif KR Variable", "Batang", serif',
  free: 'Freesentation, sans-serif',
  system: 'system-ui, sans-serif',
}

// Choose light or dark text independently for each user-selected background.
function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(pair => {
    const value = parseInt(pair, 16) / 255
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
  })
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
}

function update() {
  const paper = luminance(surface.value)
  const highlight = luminance(accent.value)
  const ink = paper > .179 ? '#131b1e' : '#ffffff'
  const contrast = (Math.max(paper, highlight) + .05) / (Math.min(paper, highlight) + .05)
  const tokens = {
    surface: surface.value, accent: accent.value, ink,
    'accent-text': contrast >= 4.5 ? accent.value : ink,
    'on-accent': highlight > .179 ? '#0b1012' : '#ffffff',
    raised: 'color-mix(in srgb,var(--surface) 87%,white)',
    muted: 'color-mix(in srgb,var(--ink) 88%,var(--surface))',
    line: 'color-mix(in srgb,var(--surface) 68%,var(--ink))',
    'game-font': families[font.value],
  }
  for (const [name,value] of Object.entries(tokens)) previews.style.setProperty('--'+name,value)
  for (const picker of [surface,accent]) picker.nextElementSibling.value = picker.value.toUpperCase()
}

for (const picker of [surface,accent]) picker.addEventListener('input',update)
font.addEventListener('change',update)
const observer = new ResizeObserver(entries => {
  for (const {target,contentRect} of entries) target.style.setProperty('--scale',contentRect.width / 1280)
})
for (const viewport of previews.querySelectorAll('.viewport')) observer.observe(viewport)
update()
