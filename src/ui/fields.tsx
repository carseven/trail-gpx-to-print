import { useId, useState, type ReactNode } from 'react'

function formatNumber(value: number): string {
  return String(Number(value.toPrecision(6)))
}

interface NumberFieldProps {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
}

// Commits while typing when the value is valid, and clamps to the range when the field loses focus.
export function NumberField({ label, value, onChange, min, max, step, unit }: NumberFieldProps) {
  const id = useId()
  const [text, setText] = useState(formatNumber(value))
  const [seen, setSeen] = useState(value)

  // A value that changes from outside, such as a reset, replaces the text unless the text already means the same number.
  if (value !== seen) {
    setSeen(value)
    if (Number(text) !== value) setText(formatNumber(value))
  }

  const inRange = (v: number) => Number.isFinite(v) && (min === undefined || v >= min) && (max === undefined || v <= max)

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-unit">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          value={text}
          min={min}
          max={max}
          step={step ?? 'any'}
          onChange={(event) => {
            setText(event.target.value)
            const v = event.target.valueAsNumber
            if (inRange(v)) onChange(v)
          }}
          onBlur={() => {
            const v = Number(text)
            if (text.trim() === '' || !Number.isFinite(v)) {
              setText(formatNumber(value))
              return
            }
            const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v))
            setText(formatNumber(clamped))
            if (clamped !== value) onChange(clamped)
          }}
        />
        {unit && <span className="unit">{unit}</span>}
      </div>
    </div>
  )
}

interface SliderFieldProps {
  label: string
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step: number
  unit?: string
}

export function SliderField({ label, value, onChange, min, max, step, unit }: SliderFieldProps) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        <span className="value">
          {formatNumber(value)}
          {unit}
        </span>
      </label>
      <input
        id={id}
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </div>
  )
}

interface SelectFieldProps<T extends string> {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string; disabled?: boolean }[]
}

export function SelectField<T extends string>({ label, value, onChange, options }: SelectFieldProps<T>) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

interface ColorFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
}

export function ColorField({ label, value, onChange }: ColorFieldProps) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="color" value={value} onChange={(event) => onChange(event.target.value.toUpperCase())} />
    </div>
  )
}

interface TextFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
}

export function TextField({ label, value, onChange }: TextFieldProps) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

interface CheckboxFieldProps {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}

export function CheckboxField({ label, checked, onChange }: CheckboxFieldProps) {
  const id = useId()
  return (
    <div className="field checkbox">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <label htmlFor={id}>{label}</label>
    </div>
  )
}

interface SectionProps {
  title: string
  children: ReactNode
  defaultOpen?: boolean
}

interface ToggleTextFieldProps {
  label: string
  checked: boolean
  onChecked: (checked: boolean) => void
  // The text shown when nothing was typed.
  value: string
  onText: (text: string) => void
  disabled?: boolean
  note?: string
}

// A checkbox with a text box beside it. The text box keeps what the user types while it has focus, even when it is empty.
export function ToggleTextField({ label, checked, onChecked, value, onText, disabled, note }: ToggleTextFieldProps) {
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <div className="field toggle-text">
      <div className="toggle-text-label">
        <input
          id={`${id}-check`}
          type="checkbox"
          checked={checked && !disabled}
          disabled={disabled}
          onChange={(event) => onChecked(event.target.checked)}
        />
        <label htmlFor={`${id}-check`}>{label}</label>
        {disabled && note && <span className="note">{note}</span>}
      </div>
      <input
        id={id}
        type="text"
        aria-label={`${label} text`}
        value={draft ?? value}
        disabled={disabled || !checked}
        onChange={(event) => {
          setDraft(event.target.value)
          onText(event.target.value)
        }}
        onBlur={() => setDraft(null)}
      />
    </div>
  )
}

export function Section({ title, children, defaultOpen = true }: SectionProps) {
  return (
    <details className="section" open={defaultOpen}>
      <summary>{title}</summary>
      <div className="section-body">{children}</div>
    </details>
  )
}

export function Advanced({ children }: { children: ReactNode }) {
  return (
    <details className="advanced">
      <summary>More settings</summary>
      <div className="section-body">{children}</div>
    </details>
  )
}
