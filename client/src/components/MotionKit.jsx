import { useEffect, useRef, useState } from 'react'
import { animate, motion, useInView, useReducedMotion } from 'motion/react'

// ponytail: shared Motion (motion.dev) building blocks. Every effect here is short, once per view,
// and turns off for people who ask for less motion (useReducedMotion + MotionConfig in main.jsx).

/** A number that counts up once when it scrolls into view. Screen readers get the final value. */
export function CountUp({ value, format = String, duration = 1.1, className = '' }) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, margin: '-40px' })
  const reduce = useReducedMotion()
  const target = Number(value) || 0
  const [shown, setShown] = useState(0)

  useEffect(() => {
    if (!inView || reduce) return
    const controls = animate(0, target, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setShown(v),
    })
    return () => controls.stop()
  }, [inView, target, duration, reduce])

  return (
    <span ref={ref} className={`tabular-nums ${className}`} aria-label={format(target)}>
      <span aria-hidden="true">{format(reduce ? target : shown)}</span>
    </span>
  )
}

// ponytail: a parent reveals its children one after the other (stagger), once, on scroll.
export const staggerParent = { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } } }
export const staggerChild = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } },
}

export function StaggerGroup({ children, className = '', as = 'div', ...rest }) {
  const M = motion[as]
  return (
    <M initial="hidden" whileInView="show" viewport={{ once: true, margin: '-50px' }} variants={staggerParent} className={className} {...rest}>
      {children}
    </M>
  )
}

export function StaggerItem({ children, className = '', as = 'div', ...rest }) {
  const M = motion[as]
  return (
    <M variants={staggerChild} className={className} {...rest}>
      {children}
    </M>
  )
}
