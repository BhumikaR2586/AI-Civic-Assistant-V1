import { Button } from '@/components/ui/Button'
import { AlertIcon } from '@/components/icons'
import { useTranslation } from '@/i18n/useTranslation'

interface Props {
  title?: string
  description?: string
  onRetry?: () => void
  retryLabel?: string
}

export function ErrorState({ title, description, onRetry, retryLabel }: Props) {
  const { t } = useTranslation()
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-6 py-10 text-center"
    >
      <div className="grid h-11 w-11 place-items-center rounded-full bg-red-100 text-red-700" aria-hidden="true">
        <AlertIcon className="h-6 w-6" />
      </div>
      <h2 className="text-base font-semibold text-slate-900">{title ?? t('state.error.title')}</h2>
      <p className="max-w-md text-sm text-slate-700">{description ?? t('state.error.body')}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-1">
          {retryLabel ?? t('state.error.retry')}
        </Button>
      ) : null}
    </div>
  )
}
