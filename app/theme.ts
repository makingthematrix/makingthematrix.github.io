export const themeKey = 'makingthematrix:theme'

type Theme = 'dark' | 'light'
const record = /^(dark|light)(?::\d+-\d+-\d+-\d+)?$/
let observed: string | null | undefined
let unsaved: Theme | undefined

function observeStorage() {
  if (observed === undefined) observed = document.documentElement.dataset.initialTheme ?? null
  try {
    const current = localStorage.getItem(themeKey)
    if (current !== observed) unsaved = undefined
    observed = current
  } catch { /* Keep the last observation while storage is unavailable. */ }
}

export function readTheme(): Theme | null {
  observeStorage()
  const theme = record.exec(observed ?? '')?.[1]
  return unsaved ?? (theme === 'dark' || theme === 'light' ? theme : null)
}

export function saveTheme(choice: Theme) {
  observeStorage()
  try {
    const value = `${choice}:${crypto.getRandomValues(new Uint32Array(4)).join('-')}`
    localStorage.setItem(themeKey, value)
    observed = value
    unsaved = undefined
  } catch { unsaved = choice }
}

export const restoreTheme = `try{const v=localStorage.getItem(${JSON.stringify(themeKey)}),t=${record}.exec(v);if(t){const root=document.documentElement;root.dataset.initialTheme=v;root.classList.add(t[1])}}catch{}`
