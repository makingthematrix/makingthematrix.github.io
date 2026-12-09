export const themeKey = 'makingthematrix:theme'
export const restoreTheme = `try{const t=localStorage.getItem(${JSON.stringify(themeKey)});if(t==='dark'||t==='light')document.documentElement.classList.add(t)}catch{}`
