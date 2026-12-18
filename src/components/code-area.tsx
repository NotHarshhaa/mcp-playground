'use client'

import { useRef, type ComponentProps } from 'react'

/** A text area with line numbers, so a finding on "Line 12" is easy to place. */
export function CodeArea({ value, ...props }: Omit<ComponentProps<'textarea'>, 'value'> & { value: string }) {
  const gutter = useRef<HTMLDivElement>(null)
  const lines = value.split('\n').length

  return (
    <div className="relative">
      <textarea
        {...props}
        data-code
        value={value}
        spellCheck={false}
        wrap="off"
        onScroll={(event) => {
          if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop
        }}
        className="field block resize-y py-3.5 pl-14 font-mono leading-relaxed sm:text-sm"
      />
      <div
        ref={gutter}
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 w-11 overflow-hidden py-3.5 text-right font-mono text-base leading-relaxed whitespace-pre text-muted-foreground select-none sm:text-sm"
      >
        {Array.from({ length: lines }, (_, index) => index + 1).join('\n')}
      </div>
    </div>
  )
}

/** Selects a line of the code field inside `form` and scrolls to it. */
export function goToLine(form: HTMLFormElement | null, line: number) {
  const area = form?.querySelector<HTMLTextAreaElement>('textarea[data-code]')
  if (!area) return
  const lines = area.value.split('\n')
  const index = Math.min(line, lines.length) - 1
  const start = lines.slice(0, index).join('\n').length + (index > 0 ? 1 : 0)
  area.focus({ preventScroll: true })
  area.setSelectionRange(start, start + lines[index]!.length)
  const lineHeight = Number.parseFloat(getComputedStyle(area).lineHeight)
  area.scrollTop = Math.max(0, index * lineHeight - area.clientHeight / 3)
  area.scrollIntoView({ block: 'center' })
}
