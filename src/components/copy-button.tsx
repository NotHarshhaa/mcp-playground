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
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!copied && !failed) return
    const timer = window.setTimeout(() => {
      setCopied(false)
      setFailed(false)
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [copied, failed])

  const copy = async () => {
    let text: string
    try {
      text = typeof getText === 'string' ? getText : getText()
    } catch (error) {
      onError?.(error instanceof Error ? error.message : 'There is nothing to copy yet.')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setFailed(true)
      onError?.('The browser blocked access to the clipboard.')
    }
  }

  return (
    <button type="button" onClick={copy} className={cn('button', className)}>
      {copied ? <Check aria-hidden /> : <Icon aria-hidden />}
      <span aria-live="polite">{copied ? 'Copied' : failed ? 'Copy failed' : label}</span>
    </button>
  )
}
