import { useEffect, useRef, useState, type ComponentType } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { useTranslation } from '@/i18n/useTranslation'
import { LanguageSwitcher } from './LanguageSwitcher'
import {
  BrandEmblem,
  ChatIcon,
  ClipboardIcon,
  HomeIcon,
  InfoIcon,
  MenuIcon,
  MessageSquareIcon,
  SearchIcon,
  ShieldCheckIcon,
  type IconProps,
} from './icons'

const PRIMARY: ReadonlyArray<{
  to: string
  key: string
  Icon: ComponentType<IconProps>
  end?: boolean
}> = [
  { to: '/', key: 'nav.home', Icon: HomeIcon, end: true },
  { to: '/ask', key: 'nav.ask', Icon: ChatIcon },
  { to: '/complaints', key: 'nav.complaints', Icon: ClipboardIcon },
  { to: '/officer', key: 'nav.officer', Icon: ShieldCheckIcon },
]

export function AppHeader() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const isOfficerArea = pathname.startsWith('/officer')

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    function onPointerDown(e: MouseEvent) {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen])

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-shell items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="group flex items-center gap-2.5 text-slate-900">
          <BrandEmblem className="h-9 w-9 shrink-0 text-primary-600 transition-transform duration-150 group-hover:scale-105" />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-bold leading-none tracking-tight text-slate-900 sm:text-base">
                {t('app.name')}
              </span>
              {isOfficerArea && (
                <span className="hidden rounded-md bg-primary-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-800 sm:inline-block">
                  Portal
                </span>
              )}
            </div>
            <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
              {t('app.shortName')} · Mumbai
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 rounded-xl border border-slate-200/80 bg-slate-100/70 p-1 md:flex"
        >
          {PRIMARY.map(({ to, key, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                [
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-all duration-150',
                  isActive
                    ? 'bg-white text-primary-700 shadow-sm'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900',
                ].join(' ')
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{t(key)}</span>
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label={t('nav.menu')}
              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
            >
              <MenuIcon className="h-4 w-4" />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="animate-fade-in absolute right-0 top-full z-50 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-float"
              >
                <Link
                  role="menuitem"
                  to="/complaints"
                  state={{ mode: 'track' }}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-950"
                >
                  <SearchIcon className="h-4 w-4 text-slate-400" />
                  <span>Track a Complaint</span>
                </Link>
                <Link
                  role="menuitem"
                  to="/officer"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-primary-800 transition hover:bg-primary-50"
                >
                  <ShieldCheckIcon className="h-4 w-4 text-primary-600" />
                  <span>{t('nav.officer')}</span>
                </Link>
                <div className="my-1 border-t border-slate-100" />
                <Link
                  role="menuitem"
                  to="/about"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50 hover:text-slate-950"
                >
                  <InfoIcon className="h-4 w-4 text-slate-400" />
                  <span>{t('nav.about')}</span>
                </Link>
                <Link
                  role="menuitem"
                  to="/feedback"
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm text-slate-700 transition hover:bg-slate-50 hover:text-slate-950"
                >
                  <MessageSquareIcon className="h-4 w-4 text-slate-400" />
                  <span>{t('nav.feedback')}</span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}
