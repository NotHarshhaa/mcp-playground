'use client'

import { useId, useState } from 'react'
import { ChevronDown, FileUp } from 'lucide-react'
import type { Field, RemoteTool } from '@/lib/mcp-client'
import { cn } from '@/lib/utils'
import { CodeArea } from './code-area'

export type Values = Record<string, string>

type Kind = 'choice' | 'number' | 'integer' | 'boolean' | 'string' | 'json'

/** The choices of a field, including one that is optional and so also accepts null. */
function choicesOf({ enum: choices, anyOf = [] }: Field): unknown[] | undefined {
  const real = anyOf.filter(({ type }) => type !== 'null')
  return (choices ?? (real.length === 1 ? real[0]!.enum : undefined))?.filter((choice) => choice !== null)
}

/** Optional fields often arrive as "this type or null", so the first real type decides. */
function kindOf(field: Field): Kind {
  if (choicesOf(field)) return 'choice'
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

/** Long input gets a code editor. An example with several lines gives it away. */
export const isCodeField = (field: Field) =>
  kindOf(field) === 'json' || String(field.examples?.[0] ?? '').includes('\n')

/** Keeps the page responsive when a field sets no limit of its own. */
const MAX_FILE_LENGTH = 200_000

export const fieldsOf = (tool: RemoteTool) => Object.entries(tool.inputSchema.properties ?? {}).map(([name, field]): [string, Field] => [
    name,
    // JSON Schema also allows `true` here, meaning anything goes.
    typeof field === 'object' && field !== null ? field : {}
  ])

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
          return [[name, choicesOf(field)!.find((option) => String(option) === value) ?? value]]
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
  const [fileError, setFileError] = useState<string>()
  const kind = kindOf(field)
  const isCode = isCodeField(field)
  const options = kind === 'choice' ? choicesOf(field)!.map(String) : kind === 'boolean' ? ['true', 'false'] : undefined
  const shared = {
    id,
    name,
    value,
    required,
    'aria-describedby': field.description ? `${id}-hint` : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value)
  }

  const openFile = async (file?: File) => {
    if (!file) return
    const text = await file.text().catch(() => undefined)
    const limit = field.maxLength ?? MAX_FILE_LENGTH
    if (text === undefined || text.includes('\0')) return setFileError(`${file.name} is not a text file.`)
    if (text.length > limit) {
      return setFileError(`${file.name} is too long. The limit is ${limit.toLocaleString('en-US')} characters.`)
    }
    setFileError(undefined)
    onChange(text.replace(/\r\n/g, '\n'))
  }

  return (
    <div className={cn('min-w-0', isCode && 'sm:col-span-2')}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block font-medium wrap-anywhere">
          {field.title ?? name}
          {!required && <span className="font-normal text-muted-foreground"> (optional)</span>}
        </label>
        <span className="flex gap-1">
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
          {isCode && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium text-primary transition-colors focus-within:outline-2 focus-within:outline-signal hover:bg-tonal">
              <FileUp aria-hidden className="size-3.5" />
              Open file
              <input
                type="file"
                className="sr-only"
                aria-label={`Open a file for ${field.title ?? name}`}
                onChange={(event) => {
                  void openFile(event.target.files?.[0])
                  // Lets the same file be opened again after an edit.
                  event.target.value = ''
                }}
              />
            </label>
          )}
        </span>
      </div>
      {options ? (
        <div className="relative">
          <select {...shared} className="field appearance-none pr-11">
            <option value="">{required ? 'Choose one' : 'Not set'}</option>
            {options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2" />
        </div>
      ) : isCode ? (
        <CodeArea
          {...shared}
          rows={kind === 'json' ? 4 : 12}
          maxLength={field.maxLength}
          placeholder={kind === 'json' ? 'JSON' : 'Paste here, or drop a file'}
          onDrop={(event) => {
            if (event.dataTransfer.files.length === 0) return
            event.preventDefault()
            void openFile(event.dataTransfer.files[0])
          }}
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
      {fileError && (
        <p role="alert" className="mt-1.5 text-sm wrap-anywhere text-destructive">
          {fileError}
        </p>
      )}
      {field.description && (
        <p id={`${id}-hint`} className="mt-1.5 text-sm wrap-anywhere text-muted-foreground">
          {field.description}
        </p>
      )}
    </div>
  )
}
