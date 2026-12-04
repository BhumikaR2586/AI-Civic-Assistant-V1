import type { ButtonHTMLAttributes, ReactNode } from 'react'

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean
  icon?: ReactNode
}

export function Chip({
  selected = false,
  icon,
  className = '',
  children,
  type = 'button',
  ...rest
}: ChipProps) {
  const base =
    'inline-flex items-center gap-2 min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs sm:text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2'
  const state = selected
    ? 'bg-primary-600 border-primary-600 text-white shadow-sm'
    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900'
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={[base, state, className].filter(Boolean).join(' ')}
      {...rest}
    >
      {icon ? <span aria-hidden="true" className="shrink-0">{icon}</span> : null}
      <span>{children}</span>
    </button>
  )
}
