type IconProps = { size?: number; className?: string };

function Svg({ size = 24, className, strokeWidth = 1.75, children }: IconProps & { strokeWidth?: number; children: React.ReactNode }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={`shrink-0 ${className ?? ""}`}>{children}</svg>;
}

export const CheckIcon = (p: IconProps) => <Svg {...p} strokeWidth={2.25}><path d="M5 12.5l4.5 4.5L19 7" /></Svg>;
export const CrossIcon = (p: IconProps) => <Svg {...p} strokeWidth={2.25}><path d="M6 6l12 12M18 6L6 18" /></Svg>;
export const ChevronRight = (p: IconProps) => <Svg {...p} strokeWidth={2.25}><path d="M9 5l7 7-7 7" /></Svg>;
export const ChevronLeft = (p: IconProps) => <Svg {...p} strokeWidth={2.25}><path d="M15 5l-7 7 7 7" /></Svg>;
export const ClockIcon = (p: IconProps) => <Svg {...p} strokeWidth={1.75}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></Svg>;
export const BookIcon = (p: IconProps) => <Svg {...p} strokeWidth={1.75}><path d="M4 5h7a2 2 0 0 1 1 .3V20a2 2 0 0 0-1-.3H4zM20 5h-7a2 2 0 0 0-1 .3V20a2 2 0 0 1 1-.3h7z" /></Svg>;
export const PencilIcon = (p: IconProps) => <Svg {...p} strokeWidth={1.75}><path d="M4 20l1-4L16 5l3 3L8 19z" /></Svg>;
export const ChatIcon = (p: IconProps) => <Svg {...p} strokeWidth={1.75}><path d="M4 5h16v11H9l-5 4z" /></Svg>;
export const LockIcon = (p: IconProps) => <Svg {...p} strokeWidth={1.75}><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Svg>;
export const LotusIcon = (p: IconProps) => <Svg {...p} strokeWidth={1.6}><path d="M12 20c-3-2-4-6 0-11 4 5 3 9 0 11zM12 20c-5 0-8-3-8-7 4 0 7 3 8 7zM12 20c5 0 8-3 8-7-4 0-7 3-8 7z" /></Svg>;
export const HomeIcon = (p: IconProps) => <Svg {...p} strokeWidth={1.75}><path d="M4 11l8-7 8 7v9H4z" /></Svg>;
export const SparkleIcon = (p: IconProps) => <Svg {...p} strokeWidth={1.75}><path d="M11 3l1.9 5.6L18.5 10.5 12.9 12.4 11 18l-1.9-5.6L3.5 10.5l5.6-1.9z" /><path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" /></Svg>;
export const PlayIcon = (p: IconProps) => <Svg {...p}><path d="M8 5l11 7-11 7z" /></Svg>;
export const CalendarIcon = (p: IconProps) => <Svg {...p}><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M8 3v4M16 3v4" /></Svg>;
export const TrophyIcon = (p: IconProps) => <Svg {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M10 17h4" /></Svg>;
export const ArrowRight = (p: IconProps) => <Svg {...p}><path d="M5 12h14M13 6l6 6-6 6" /></Svg>;
