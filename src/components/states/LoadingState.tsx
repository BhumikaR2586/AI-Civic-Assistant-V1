import { useTranslation } from '@/i18n/useTranslation'

export function LoadingState({ label }: { label?: string }) {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200/80 bg-white py-12 text-slate-600 shadow-card"
    >
      <span className="grid h-10 w-10 place-items-center rounded-full bg-primary-50">
        <svg className="h-5 w-5 animate-spin text-primary-600" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
          <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </span>
      <p className="text-sm font-medium text-slate-600">{label ?? t('state.loading')}</p>
    </div>
  )
}
