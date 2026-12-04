import type { ReactNode, SVGProps } from 'react'

export type IconProps = SVGProps<SVGSVGElement>

function Base({ children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  )
}

export const BrandEmblem = (p: IconProps) => (
  <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" focusable="false" {...p}>
    <rect width="36" height="36" rx="10" fill="currentColor" />
    <path
      d="M18 7.5L27 13v1.5H9V13l9-5.5zm-6.75 9h2.5v8h-2.5v-8zm5.5 0h2.5v8h-2.5v-8zm5.5 0h2.5v8h-2.5v-8zM8.5 26.25h19v2.25h-19v-2.25z"
      fill="#ffffff"
    />
  </svg>
)

export const HomeIcon = (p: IconProps) => (
  <Base {...p}><path d="M3 11l9-7 9 7v9a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z" /></Base>
)
export const ChatIcon = (p: IconProps) => (
  <Base {...p}><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></Base>
)
export const ClipboardIcon = (p: IconProps) => (
  <Base {...p}><rect x="8" y="3" width="8" height="4" rx="1" /><path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2" /></Base>
)
export const ListIcon = (p: IconProps) => (
  <Base {...p}><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" /><circle cx="3.5" cy="12" r="1" /><circle cx="3.5" cy="18" r="1" /></Base>
)
export const ChevronRightIcon = (p: IconProps) => (
  <Base {...p}><path d="M9 6l6 6-6 6" /></Base>
)
export const ChevronDownIcon = (p: IconProps) => (
  <Base {...p}><path d="M6 9l6 6 6-6" /></Base>
)
export const ChevronUpIcon = (p: IconProps) => (
  <Base {...p}><path d="M18 15l-6-6-6 6" /></Base>
)
export const ArrowRightIcon = (p: IconProps) => (
  <Base {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Base>
)
export const ArrowLeftIcon = (p: IconProps) => (
  <Base {...p}><path d="M19 12H5M11 18l-6-6 6-6" /></Base>
)
export const InfoIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 8h.01M11 12h1v5h1" /></Base>
)
export const AlertIcon = (p: IconProps) => (
  <Base {...p}><path d="M12 3.5L2.5 20h19z" /><path d="M12 10v4M12 17h.01" /></Base>
)
export const MenuIcon = (p: IconProps) => (
  <Base {...p}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></Base>
)
export const SearchIcon = (p: IconProps) => (
  <Base {...p}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.35-4.35" /></Base>
)
export const MapPinIcon = (p: IconProps) => (
  <Base {...p}><path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z" /><circle cx="12" cy="11" r="2.2" /></Base>
)
export const CrosshairIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="12" r="7" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="1.5" /></Base>
)
export const ShieldCheckIcon = (p: IconProps) => (
  <Base {...p}><path d="M12 2l7 3v6c0 5.25-3 9.75-7 11-4-1.25-7-5.75-7-11V5l7-3z" /><path d="M9 12l2 2 4-4" /></Base>
)
export const SparklesIcon = (p: IconProps) => (
  <Base {...p}><path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6L12 3z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z" /></Base>
)
export const CheckIcon = (p: IconProps) => (
  <Base {...p}><path d="M5 13l4 4L19 7" /></Base>
)
export const CheckCircleIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M8.5 12.5l2.5 2.5 4.5-5" /></Base>
)
export const CopyIcon = (p: IconProps) => (
  <Base {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></Base>
)
export const ExternalLinkIcon = (p: IconProps) => (
  <Base {...p}><path d="M15 3h6v6M10 14L21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></Base>
)
export const BuildingIcon = (p: IconProps) => (
  <Base {...p}><path d="M3 21h18M5 21V7l7-4 7 4v14M9 10h2M13 10h2M9 14h2M13 14h2M10 21v-3h4v3" /></Base>
)
export const ClockIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Base>
)
export const FileTextIcon = (p: IconProps) => (
  <Base {...p}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></Base>
)
export const UserIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="8" r="4" /><path d="M4 20a8 8 0 0 1 16 0" /></Base>
)
export const LockIcon = (p: IconProps) => (
  <Base {...p}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></Base>
)
export const EyeIcon = (p: IconProps) => (
  <Base {...p}><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" /><circle cx="12" cy="12" r="2.5" /></Base>
)
export const EyeOffIcon = (p: IconProps) => (
  <Base {...p}><path d="M3 3l18 18M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5M9.9 5.2A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a16.8 16.8 0 0 1-3.4 4.3M6.2 6.2A16.8 16.8 0 0 0 2 12s3.5 7 10 7a10.4 10.4 0 0 0 4.3-.9" /></Base>
)
export const RefreshIcon = (p: IconProps) => (
  <Base {...p}><path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" /></Base>
)
export const DownloadIcon = (p: IconProps) => (
  <Base {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></Base>
)
export const ChartBarIcon = (p: IconProps) => (
  <Base {...p}><path d="M3 3v18h18M7 16v-5M12 16V7M17 16v-8" /></Base>
)
export const MapIcon = (p: IconProps) => (
  <Base {...p}><path d="M9 4L3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4zM9 4v13M15 6.5v13" /></Base>
)
export const GlobeIcon = (p: IconProps) => (
  <Base {...p}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></Base>
)
export const XIcon = (p: IconProps) => (
  <Base {...p}><path d="M18 6L6 18M6 6l12 12" /></Base>
)
export const PlusIcon = (p: IconProps) => (
  <Base {...p}><path d="M12 5v14M5 12h14" /></Base>
)
export const SendIcon = (p: IconProps) => (
  <Base {...p}><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" /></Base>
)
export const ThumbsUpIcon = (p: IconProps) => (
  <Base {...p}><path d="M7 10v11M14 5.88L12.5 10h6.6a2 2 0 0 1 1.97 2.34l-1.15 6.5A2 2 0 0 1 17.95 20.5H7V10l4.2-6.6a1.6 1.6 0 0 1 2.8.88v1.6zM4 10h3v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" /></Base>
)
export const ThumbsDownIcon = (p: IconProps) => (
  <Base {...p}><path d="M17 14V3M10 18.12L11.5 14H4.9a2 2 0 0 1-1.97-2.34l1.15-6.5A2 2 0 0 1 6.05 3.5H17V14l-4.2 6.6a1.6 1.6 0 0 1-2.8-.88v-1.6zM20 14h-3V3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1z" /></Base>
)
export const LogOutIcon = (p: IconProps) => (
  <Base {...p}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></Base>
)
export const SlidersIcon = (p: IconProps) => (
  <Base {...p}><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></Base>
)
export const MessageSquareIcon = (p: IconProps) => (
  <Base {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></Base>
)
