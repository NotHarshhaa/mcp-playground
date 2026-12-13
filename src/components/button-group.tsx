'use client'

import { cn } from '@/lib/utils'

/** Material 3 connected button group: the selected button becomes a full pill. */
export function ButtonGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  className
}: {
  label: string
  options: readonly { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex flex-wrap gap-1', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-11 rounded-xl px-4 text-sm font-medium transition-[border-radius,background-color,color] duration-200',
            option.value === value
              ? 'rounded-3xl bg-primary text-primary-foreground'
              : 'bg-tonal text-tonal-foreground hover:rounded-2xl'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
