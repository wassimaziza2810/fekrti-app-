import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LogoMark } from './Logo'

// ponytail: the boot splash is CSS plus one inline SVG ring — no WebGL and no extra bytes on the JS
// bundle. It is mounted once in App, so it plays on a hard load, on login and on logout of an owner
// or an investor (AuthContext dispatches fekrti:boot), and never on in-app navigation.
const HOLD_MS = 2800 // inside the requested 2-5s window
const FADE_MS = 520
const REDUCED_HOLD_MS = 900

export default function BootScreen() {
  const { t } = useTranslation()
  const [run, setRun] = useState(0) // bumped by fekrti:boot so the splash plays again
  const [phase, setPhase] = useState('in') // in -> out -> gone
  // ponytail: read the motion preference once, so the ring animation and the timers share one duration.
  const [hold] = useState(() =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? REDUCED_HOLD_MS : HOLD_MS,
  )

  // ponytail: login and logout dispatch fekrti:boot from AuthContext, so the same splash replays
  // without a reload and without a second copy of the markup.
  useEffect(() => {
    const replay = () => {
      setPhase('in')
      setRun((n) => n + 1)
    }
    window.addEventListener('fekrti:boot', replay)
    return () => window.removeEventListener('fekrti:boot', replay)
  }, [])

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const outTimer = setTimeout(() => setPhase('out'), hold)
    // ponytail: release the scroll lock here — going 'gone' only removes the overlay, it does not
    // unmount this component, so the effect cleanup would never run.
    const endTimer = setTimeout(() => {
      document.body.style.overflow = previousOverflow
      setPhase('gone')
    }, hold + FADE_MS)
    return () => {
      clearTimeout(outTimer)
      clearTimeout(endTimer)
      document.body.style.overflow = previousOverflow
    }
  }, [run, hold])

  // ponytail: tell on-page counters that the splash is gone, so they start when the user can see them.
  useEffect(() => {
    if (phase === 'gone') window.dispatchEvent(new Event('fekrti:boot-end'))
  }, [phase])

  if (phase === 'gone') return null

  return (
    <div
      key={run}
      className={`boot-screen${phase === 'out' ? ' boot-screen-out' : ''}`}
      style={{ '--boot-hold': `${hold}ms` }}
      aria-hidden={phase === 'out' || undefined}
    >
      <span className="boot-haze" aria-hidden="true" />
      <span className="boot-grid" aria-hidden="true" />

      <div className="boot-orb">
        <span className="boot-glow" aria-hidden="true" />
        <span className="boot-sheen" aria-hidden="true" />
        <svg className="boot-ring" viewBox="0 0 100 100" aria-hidden="true">
          <circle className="boot-ring-track" cx="50" cy="50" r="45" pathLength="100" />
          <circle className="boot-ring-bar" cx="50" cy="50" r="45" pathLength="100" />
        </svg>
        <LogoMark className="boot-mark" light />
      </div>

      <p className="boot-word">
        Fekrti
        <span lang="ar">فكرتي</span>
      </p>

      <p className="boot-hint" role="status" aria-live="polite">
        {t('boot.loading')}
        <span className="boot-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      </p>
    </div>
  )
}
