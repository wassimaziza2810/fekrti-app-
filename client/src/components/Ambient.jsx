// Living background behind every page: soft drifting color orbs + a faint grid, per world.
// Sits at -z-10 inside an `isolate` root, so it never covers content or catches clicks.
// Mirror studio: iridescent washes (violet, ice, mint) behind a faint chrome grid.
const ORBS = {
  public: ['bg-azure-400/35', 'bg-ice-300/25', 'bg-ocean-300/25'],
  owner: ['bg-ocean-300/35', 'bg-mist-300/40', 'bg-azure-300/25'],
  investor: ['bg-azure-300/35', 'bg-ice-300/25', 'bg-ocean-200/30'],
  admin: ['bg-azure-200/35', 'bg-ice-200/25', 'bg-mist-300/40'],
}

export default function Ambient({ world = 'public' }) {
  const [a, b, c] = ORBS[world] || ORBS.public
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className={`absolute -start-40 -top-40 h-[38rem] w-[38rem] animate-drift rounded-full blur-3xl ${a}`} />
      <div className={`absolute -end-48 top-1/4 h-[34rem] w-[34rem] animate-drift rounded-full blur-3xl [animation-delay:-8s] ${b}`} />
      <div className={`absolute -bottom-48 start-1/4 h-[30rem] w-[30rem] animate-drift rounded-full blur-3xl [animation-delay:-15s] ${c}`} />
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(12_18_32/0.045)_1px,transparent_1px),linear-gradient(to_bottom,rgb(12_18_32/0.045)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_26%,transparent_74%)]" />
    </div>
  )
}
