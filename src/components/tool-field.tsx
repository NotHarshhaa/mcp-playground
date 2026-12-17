'use client'

import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import type { Field, RemoteTool } from '@/lib/mcp-client'
import { cn } from '@/lib/utils'

export type Values = Record<string, string>

type Kind = 'choice' | 'number' | 'integer' | 'boolean' | 'string' | 'json'

/** Optional fields often arrive as "this type or null", so the first real type decides. */
function kindOf(field: Field): Kind {
  if (field.enum) return 'choice'
  const types = [field, ...(field.anyOf ?? [])].flatMap(({ type }) => type ?? []).filter((type) => type !== 'null')
  const type = types[0]
  return type === 'number' || type === 'integer' || type === 'boolean' || type === 'string' ? type : 'json'
}

const toText = (value: unknown) =>
  value === undefined || value === null
    ? ''
    : typeof value === 'object'
      ? JSON.stringify(value, null, 2)
      : String(value)

export const fieldsOf = (tool: RemoteTool) => Object.entries(tool.inputSchema.properties ?? {})

/** Shared values win. Otherwise the form starts from the examples and defaults in the schema. */
export function initialValues(tool: RemoteTool, shared?: Record<string, unknown>): Values {
  return Object.fromEntries(
    fieldsOf(tool).map(([name, field]) => [
      name,
      toText(shared ? shared[name] : (field.examples?.[0] ?? field.default))
    ])
  )
}

/** Form values are strings. Empty ones are left out, and the rest are converted to match the schema. */
export function toArguments(tool: RemoteTool, values: Values): Record<string, unknown> {
  return Object.fromEntries(
    fieldsOf(tool).flatMap(([name, field]) => {
      const value = values[name] ?? ''
      if (!value.trim()) return []
      switch (kindOf(field)) {
        case 'choice':
          return [[name, field.enum!.find((option) => String(option) === value) ?? value]]
        case 'number':
        case 'integer': {
          const num = Number(value)
          if (!Number.isFinite(num)) {
            throw new Error(`"${field.title ?? name}" must be a valid number.`)
          }
          if (kindOf(field) === 'integer' && !Number.isInteger(num)) {
            throw new Error(`"${field.title ?? name}" must be a whole number.`)
          }
          return [[name, num]]
        }
        case 'boolean':
          return [[name, value === 'true']]
        case 'json':
          try {
            return [[name, JSON.parse(value)]]
          } catch {
            throw new Error(`"${field.title ?? name}" must be valid JSON, such as ["one", "two"].`)
          }
        default:
          return [[name, value]]
      }
    })
  )
}

export function ToolField({
  name,
  field,
  required,
  value,
  onChange
}: {
  name: string
  field: Field
  required: boolean
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  const kind = kindOf(field)
  const isCode = kind === 'json' || String(field.examples?.[0] ?? '').includes('\n')
  const options = kind === 'choice' ? field.enum!.map(String) : kind === 'boolean' ? ['true', 'false'] : undefined
  const shared = {
    id,
    name,
    value,
    required,
    'aria-describedby': field.description ? `${id}-hint` : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value)
  }

  return (
    <div className={cn('min-w-0', isCode && 'sm:col-span-2')}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block font-medium wrap-anywhere">
          {field.title ?? name}
          {!required && <span className="font-normal text-muted-foreground"> (optional)</span>}
        </label>
        {kind === 'json' && value.trim().length > 0 && (
          <button
            type="button"
            onClick={() => {
              try {
                onChange(JSON.stringify(JSON.parse(value), null, 2))
              } catch {
                // Leave invalid JSON untouched so the user can fix it.
              }
            }}
            className="rounded-full px-2.5 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-tonal"
          >
            Format JSON
          </button>
        )}
      </div>
      {options ? (
        <div className="relative">
          <select {...shared} className="field appearance-none pr-11">
            <option value="">{required ? 'Choose one' : 'Any'}</option>
            {options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2" />
        </div>
      ) : isCode ? (
        <textarea
          {...shared}
          rows={kind === 'json' ? 4 : 12}
          maxLength={field.maxLength}
          placeholder={kind === 'json' ? 'JSON' : undefined}
          spellCheck={false}
          wrap="off"
          className="field resize-y py-3.5 font-mono leading-relaxed sm:text-sm"
        />
      ) : kind === 'string' && !field.examples ? (
        // Without an example there is no telling how long the text is, so the field grows with it.
        <textarea
          {...shared}
          rows={1}
          maxLength={field.maxLength}
          className="field block field-sizing-content max-h-80 resize-none py-4"
        />
      ) : (
        <input
          {...shared}
          type={kind === 'string' ? 'text' : 'number'}
          step={kind === 'number' ? 'any' : undefined}
          min={field.minimum}
          max={field.maximum}
          maxLength={field.maxLength}
          autoComplete="off"
          spellCheck={false}
          className="field"
        />
      )}
      {field.description && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm wrap-anywhere text-muted-foreground">
          {field.description}
        </p>
      )}
    </div>
  )
}
