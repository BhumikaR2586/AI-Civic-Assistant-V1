import { useEffect, useRef, useState } from 'react'
import { useTranslation } from '@/i18n/useTranslation'
import type { Language } from '@/i18n/types'
import { CheckIcon, ChevronDownIcon, GlobeIcon } from './icons'

const LANGUAGES: Array<{ code: Language; labelKey: string; short: string }> = [
  { code: 'en', labelKey: 'language.english', short: 'EN' },
  { code: 'hi', labelKey: 'language.hindi', short: 'हिं' },
  { code: 'mr', labelKey: 'language.marathi', short: 'म' },
]

export function LanguageSwitcher() {
  const { language, setLanguage, t } = useTranslation()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const current = LANGUAGES.find((l) => l.code === language) ?? LANGUAGES[0]

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t('nav.language')}
        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 sm:px-3 sm:text-sm"
      >
        <GlobeIcon className="h-4 w-4 text-primary-600" />
        <span className="hidden sm:inline">{t(current.labelKey)}</span>
        <span className="sm:hidden">{current.short}</span>
        <ChevronDownIcon className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={t('nav.language')}
          className="animate-fade-in absolute right-0 top-full z-50 mt-2 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-float"
        >
          {LANGUAGES.map((item) => {
            const active = item.code === language
            return (
              <li key={item.code} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    setLanguage(item.code)
                    setOpen(false)
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm transition ${
                    active
                      ? 'bg-primary-50 font-semibold text-primary-800'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{t(item.labelKey)}</span>
                  {active && <CheckIcon className="h-4 w-4 text-primary-600" />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
