// Living background behind every page: soft drifting color orbs + a faint grid, per world.
// Sits at -z-10 inside an `isolate` root, so it never covers content or catches clicks.
// Royal studio: cobalt bloom with a metallic-gold rim light behind a faint grid.
const ORBS = {
  public: ['bg-azure-400/40', 'bg-gold-300/30', 'bg-navy-400/25'],
  owner: ['bg-navy-400/30', 'bg-gold-200/30', 'bg-azure-300/30'],
  investor: ['bg-azure-300/40', 'bg-gold-300/25', 'bg-navy-300/30'],
  admin: ['bg-azure-200/40', 'bg-gold-200/25', 'bg-mist-300/50'],
}

export default function Ambient({ world = 'public' }) {
  const [a, b, c] = ORBS[world] || ORBS.public
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className={`absolute -start-40 -top-40 h-[38rem] w-[38rem] animate-drift rounded-full blur-3xl ${a}`} />
      <div className={`absolute -end-48 top-1/4 h-[34rem] w-[34rem] animate-drift rounded-full blur-3xl [animation-delay:-8s] ${b}`} />
      <div className={`absolute -bottom-48 start-1/4 h-[30rem] w-[30rem] animate-drift rounded-full blur-3xl [animation-delay:-15s] ${c}`} />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(12_31_92/0.05)_1px,transparent_1px),linear-gradient(to_bottom,rgb(12_31_92/0.05)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_26%,transparent_74%)]" />
    </div>
  )
}
