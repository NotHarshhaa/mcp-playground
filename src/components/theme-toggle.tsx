'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  return (
    // The `dark` class moves the switch, which avoids a hydration mismatch.
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
      aria-label="Toggle theme"
      title="Toggle theme"
      className="theme-switch"
    >
      <span>
        <Sun className="dark:hidden" />
        <Moon className="hidden dark:block" />
      </span>
    </button>
  )
}
