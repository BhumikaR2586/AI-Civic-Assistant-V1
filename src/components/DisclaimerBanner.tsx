import { InfoIcon, ShieldCheckIcon } from './icons'
import { useTranslation } from '@/i18n/useTranslation'

export function DisclaimerBanner({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  return (
    <div
      role="note"
      className="flex items-center gap-3 rounded-xl border border-primary-200/80 bg-primary-50/70 px-4 py-2.5 text-primary-900"
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary-100 text-primary-700">
        {compact ? <InfoIcon className="h-4 w-4" /> : <ShieldCheckIcon className="h-4 w-4" />}
      </span>
      <p className={compact ? 'text-xs sm:text-sm font-medium' : 'text-sm font-medium'}>
        {t('disclaimer.short')}
      </p>
    </div>
  )
}
