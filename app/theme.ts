export const themeKey = 'makingthematrix:theme'

type Theme = 'dark' | 'light'
let unsaved: { choice: Theme, previous: string | null } | undefined

function storedValue() {
  try { return localStorage.getItem(themeKey) } catch { return undefined }
}

export function readTheme(): Theme | null {
  const value = storedValue()
  if (unsaved && (value === undefined || value === unsaved.previous)) return unsaved.choice
  unsaved = undefined
  if (value === undefined) {
    const classes = document.documentElement.classList
    return classes.contains('dark') ? 'dark' : classes.contains('light') ? 'light' : null
  }
  return value === 'dark' || value === 'light' ? value : null
}

export function saveTheme(choice: Theme) {
  const previous = storedValue() ?? null
  try {
    localStorage.setItem(themeKey, choice)
    unsaved = undefined
  } catch { unsaved = { choice, previous } }
}

export const restoreTheme = `try{const t=localStorage.getItem(${JSON.stringify(themeKey)});if(t==='dark'||t==='light')document.documentElement.classList.add(t)}catch{}`
