import { NavLink } from 'react-router-dom'
import type { ComponentType } from 'react'
import { useTranslation } from '@/i18n/useTranslation'
import { ChatIcon, ClipboardIcon, HomeIcon, ListIcon, type IconProps } from './icons'

type Item = {
  to: string
  key: string
  Icon: ComponentType<IconProps>
  end?: boolean
  state?: { mode: 'raise' | 'track' }
}

const ITEMS: Item[] = [
  { to: '/', key: 'nav.home', Icon: HomeIcon, end: true },
  { to: '/ask', key: 'nav.ask', Icon: ChatIcon },
  { to: '/report', key: 'nav.report', Icon: ClipboardIcon, state: { mode: 'raise' } },
  { to: '/complaints', key: 'nav.complaints', Icon: ListIcon, state: { mode: 'track' } },
]

export function BottomNav() {
  const { t } = useTranslation()
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <ul className="grid grid-cols-4">
        {ITEMS.map(({ to, key, Icon, end, state }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={end}
              state={state}
              className={({ isActive }) =>
                [
                  'flex min-h-[58px] flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium transition-colors',
                  isActive ? 'text-primary-700' : 'text-slate-500 hover:text-slate-800',
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={[
                      'grid h-7 w-12 place-items-center rounded-full transition-all duration-150',
                      isActive ? 'bg-primary-100 text-primary-700' : '',
                    ].join(' ')}
                  >
                    <Icon className="h-4.5 w-4.5" style={{ width: '18px', height: '18px' }} />
                  </span>
                  <span>{t(key)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
