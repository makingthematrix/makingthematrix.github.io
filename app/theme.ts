export const themeKey = 'makingthematrix:theme'
export const restoreTheme = `try{if(localStorage.getItem(${JSON.stringify(themeKey)})==='dark')document.documentElement.classList.add('dark')}catch{}`
