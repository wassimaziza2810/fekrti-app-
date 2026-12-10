import { motion, useScroll, useSpring } from 'framer-motion'

/** Aurora scroll rail: shows reading progress across the top of every layout. */
export default function ScrollProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 130, damping: 26, mass: 0.2 })
  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="scroll-rail pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-[linear-gradient(90deg,#1b47e8,#2f63ff_45%,#f7c13c_85%,#ffe79a)]"
    />
  )
}
