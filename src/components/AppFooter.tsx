import { Link } from 'react-router-dom'
import { useTranslation } from '@/i18n/useTranslation'
import { BrandEmblem, ShieldCheckIcon } from './icons'

export function AppFooter() {
  const { t } = useTranslation()
  return (
    <footer className="border-t border-slate-200/80 bg-white">
      <div className="mx-auto max-w-shell px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-12">
          <div className="space-y-3 md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-2.5 text-slate-900">
              <BrandEmblem className="h-7 w-7 text-primary-600" />
              <span className="font-display text-sm font-bold text-slate-900">{t('app.name')}</span>
            </Link>
            <p className="max-w-md text-xs leading-relaxed text-slate-600">
              {t('disclaimer.short')} Guides are grounded on allow-listed official government domains for citizen convenience.
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
              <ShieldCheckIcon className="h-3.5 w-3.5" />
              <span>Allow-listed .gov.in sources</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 text-xs sm:grid-cols-3 md:col-span-7">
            <div className="space-y-2.5">
              <p className="font-semibold uppercase tracking-wider text-slate-500">Citizen Tools</p>
              <ul className="space-y-2 text-slate-600">
                <li><Link to="/" className="hover:text-primary-700 hover:underline">Document Guides</Link></li>
                <li><Link to="/ask" className="hover:text-primary-700 hover:underline">AI Civic Chatbot</Link></li>
                <li><Link to="/report" className="hover:text-primary-700 hover:underline">Raise Complaint</Link></li>
                <li><Link to="/complaints" state={{ mode: 'track' }} className="hover:text-primary-700 hover:underline">Track Complaint</Link></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-semibold uppercase tracking-wider text-slate-500">Trust &amp; Info</p>
              <ul className="space-y-2 text-slate-600">
                <li><Link to="/about" className="hover:text-primary-700 hover:underline">{t('nav.about')}</Link></li>
                <li><Link to="/feedback" className="hover:text-primary-700 hover:underline">{t('footer.feedback')}</Link></li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <p className="font-semibold uppercase tracking-wider text-slate-500">Municipal Ops</p>
              <ul className="space-y-2 text-slate-600">
                <li><Link to="/officer" className="hover:text-primary-700 hover:underline">{t('nav.officer')}</Link></li>
                <li><Link to="/officer/login" className="hover:text-primary-700 hover:underline">Officer Sign In</Link></li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
          <span>Mumbai Civic &amp; Document Assistant</span>
          <span>English · हिन्दी · मराठी</span>
        </div>
      </div>
    </footer>
  )
}
