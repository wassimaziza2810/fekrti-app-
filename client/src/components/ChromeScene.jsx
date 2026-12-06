import { Khatam } from './public/shared'

/**
 * The signature 3D moment of the mirror design: a polished chrome orb, the seed emblem embossed on it,
 * three orbiting rings and a light pool on the floor. Pure CSS 3D (see index.css) with a framer-free
 * float so it stays cheap and honours prefers-reduced-motion. Decorative: the caller supplies the label.
 */
export default function ChromeScene({ className = '' }) {
  return (
    <div className={`orb-stage ${className}`} data-tilt aria-hidden="true">
      <div className="orb-floor" />
      <div className="orb-shadow" />
      <div className="orb-tilt">
        <div className="orb-rings animate-ring-spin">
          <span className="orb-ring orb-ring-a" />
          <span className="orb-ring orb-ring-b" />
          <span className="orb-ring orb-ring-c" />
        </div>
        <div className="orb-sphere">
          <span className="orb-glint" />
        </div>
        <Khatam className="orb-mark" />
      </div>
    </div>
  )
}
