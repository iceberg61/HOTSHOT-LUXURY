import { Sun, Moon } from 'lucide-react'
import useThemeStore from '../store/themeStore'

function ThemeToggle({ className = '' }) {
  const theme = useThemeStore((state) => state.theme)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const isLight = theme === 'light'

  return (
    <button
      onClick={toggleTheme}
      aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      title={isLight ? 'Dark mode' : 'Light mode'}
      className={`text-zinc-400 hover:text-white transition-colors cursor-pointer ${className}`}
    >
      {isLight ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  )
}

export default ThemeToggle