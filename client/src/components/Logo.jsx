import { Link } from 'react-router-dom'

// Lightbulb whose filament is a sprouting seed, with a small khatam (8-point star) spark.
export function LogoMark({ className = 'h-9 w-9', light = false }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M20 5.5a10.5 10.5 0 0 0-6 19.1c.9.7 1.5 1.7 1.5 2.8V29h9v-1.6c0-1.1.6-2.1 1.5-2.8A10.5 10.5 0 0 0 20 5.5z"
        fill="none"
        className={light ? 'stroke-white' : 'stroke-navy-900'}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path d="M16.5 32.5h7M17.5 35.5h5" className={light ? 'stroke-white' : 'stroke-navy-900'} strokeWidth="2.2" strokeLinecap="round" />
      <g className="fill-emerald-500 stroke-emerald-500" strokeWidth="1.2" strokeLinejoin="round">
        <path d="M20 25v-7" fill="none" strokeWidth="2" strokeLinecap="round" />
        <path d="M20 19c-2.9 0-4.6-1.7-4.6-4.6 2.9 0 4.6 1.7 4.6 4.6z" />
        <path d="M20 16.6c0-2.9 1.7-4.6 4.6-4.6 0 2.9-1.7 4.6-4.6 4.6z" />
      </g>
      <g className="fill-ice-500" transform="translate(32.5 7.5)">
        <rect x="-3" y="-3" width="6" height="6" />
        <rect x="-3" y="-3" width="6" height="6" transform="rotate(45)" />
      </g>
    </svg>
  )
}

export default function Logo({ to = '/', light = false }) {
  return (
    <Link to={to} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg" aria-label="Fekrti / فكرتي">
      <LogoMark light={light} />
      <span className={`flex items-baseline gap-1.5 text-xl font-bold tracking-tight ${light ? 'text-white' : 'text-navy-900'}`}>
        Fekrti
        <span className={`font-[Cairo_Variable] text-lg font-bold ${light ? 'text-emerald-300' : 'text-emerald-600'}`} lang="ar">
          فكرتي
        </span>
      </span>
    </Link>
  )
}
