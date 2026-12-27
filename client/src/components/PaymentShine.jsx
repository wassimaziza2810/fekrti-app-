import { useEffect, useState } from 'react'
import { useReducedMotion } from 'framer-motion'

const HOLD_MS = 2100
const FADE_MS = 600

/**
 * Payment shine: a gold light bulb switches on over the blurred page as soon as a payment is confirmed,
 * for the owner and the investor alike. Decorative only (aria-hidden): the page states the outcome.
 * ponytail: purely visual, no server link; the caller mounts it on the success state.
 */
export default function PaymentShine({ active }) {
  const reduce = useReducedMotion()
  const hold = reduce ? 800 : HOLD_MS
  const [phase, setPhase] = useState('idle')

  useEffect(() => {
    if (!active) return undefined
    setPhase('on')
    const fade = setTimeout(() => setPhase('out'), hold)
    const end = setTimeout(() => setPhase('done'), hold + FADE_MS)
    return () => {
      clearTimeout(fade)
      clearTimeout(end)
    }
  }, [active, hold])

  if (phase === 'idle' || phase === 'done') return null

  return (
    <div className={`shine-screen${phase === 'out' ? ' shine-screen-out' : ''}`} aria-hidden="true">
      <span className="shine-halo" />
      <svg className="shine-bulb" viewBox="0 0 200 200" role="presentation" focusable="false">
        <defs>
          <radialGradient id="shine-glass" cx="40%" cy="32%" r="72%">
            <stop offset="0%" stopColor="#fffdf2" />
            <stop offset="38%" stopColor="#ffe79a" />
            <stop offset="72%" stopColor="#f7c13c" />
            <stop offset="100%" stopColor="#d99a16" />
          </radialGradient>
          <linearGradient id="shine-base" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#eef3ff" />
            <stop offset="55%" stopColor="#b9c7e4" />
            <stop offset="100%" stopColor="#7c8cad" />
          </linearGradient>
        </defs>
        <g className="shine-rays" stroke="#f7c13c" strokeWidth="5" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <path key={a} d="M100 26V8" transform={`rotate(${a} 100 92)`} />
          ))}
        </g>
        <path
          className="shine-glass"
          d="M100 50c-24 0-42 18-42 41 0 17 9 27 16 36v13h52v-13c7-9 16-19 16-36 0-23-18-41-42-41Z"
          fill="url(#shine-glass)"
        />
        <ellipse className="shine-gloss" cx="84" cy="76" rx="14" ry="9" fill="#ffffff" opacity="0.75" transform="rotate(-28 84 76)" />
        <path className="shine-filament" d="M88 118V96l6 8 6-13 6 13 6-8v22" fill="none" stroke="#c48912" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        <g className="shine-socket">
          <rect x="82" y="136" width="36" height="10" rx="4" fill="url(#shine-base)" />
          <rect x="84" y="147" width="32" height="9" rx="4" fill="url(#shine-base)" />
          <rect x="87" y="157" width="26" height="9" rx="4.5" fill="url(#shine-base)" />
        </g>
      </svg>
    </div>
  )
}
