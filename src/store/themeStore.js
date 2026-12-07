import { create } from 'zustand'

const STORAGE_KEY = 'hotshot-theme'

// Dark = no class. Light = "light" class on <html>.
const applyTheme = (theme) => {
  document.documentElement.classList.toggle('light', theme === 'light')
}

const getInitialTheme = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

const initialTheme = getInitialTheme()
applyTheme(initialTheme)

const useThemeStore = create((set, get) => ({
  theme: initialTheme,

  setTheme: (theme) => {
    applyTheme(theme)
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch {
      // storage unavailable (private mode) — theme still applies for this visit
    }
    set({ theme })
  },

  toggleTheme: () => get().setTheme(get().theme === 'light' ? 'dark' : 'light'),
}))

export default useThemeStore