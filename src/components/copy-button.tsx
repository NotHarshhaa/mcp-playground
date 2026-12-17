'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function CopyButton({
  getText,
  label = 'Copy',
  icon: Icon = Copy,
  className,
  onError
}: {
  getText: string | (() => string)
  label?: string
  icon?: LucideIcon
  className?: string
  onError?: (message: string) => void
}) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(typeof getText === 'string' ? getText : getText())
      setCopied(true)
    } catch (error) {
      if (onError) {
        onError(error instanceof Error ? error.message : 'Could not copy to clipboard.')
      }
    }
  }

  return (
    <button type="button" onClick={copy} className={cn('button', className)}>
      {copied ? <Check aria-hidden /> : <Icon aria-hidden />}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  )
}
