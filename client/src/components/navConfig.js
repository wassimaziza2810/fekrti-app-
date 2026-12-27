import { Home, Hammer, Plus, MessageCircle, UserRound, Radar, Search, Heart, Briefcase, LayoutDashboard, Users, FolderKanban, Flag, ShieldCheck } from 'lucide-react'

// Mobile bottom nav: max 5 items per role (brief §9). `primary` renders as the raised center action.
export const BOTTOM_NAV = {
  owner: [
    { to: '/owner', key: 'home', icon: Home, end: true },
    { to: '/owner/profile', key: 'atelier', icon: Hammer },
    { to: '/owner/launch?step=1', key: 'launch', icon: Plus, primary: true },
    { to: '/messages', key: 'messages', icon: MessageCircle },
    { to: '/profile', key: 'profile', icon: UserRound },
  ],
  investor: [
    { to: '/investor', key: 'radar', icon: Radar, end: true },
    { to: '/investor?focus=search#search', key: 'search', icon: Search },
    { to: '/investor#favorites', key: 'favorites', icon: Heart },
    { to: '/messages', key: 'messages', icon: MessageCircle },
    { to: '/profile', key: 'profile', icon: UserRound },
  ],
  // The Verification Room is the admin's main work page; `badge` shows the pending count.
  admin: [
    { to: '/admin/verifications', key: 'verifications', icon: ShieldCheck, badge: true },
    { to: '/admin', key: 'overview', icon: LayoutDashboard, end: true },
    { to: '/admin/users', key: 'users', icon: Users },
    { to: '/admin/projects', key: 'projects', icon: FolderKanban },
    { to: '/admin/reports', key: 'reports', icon: Flag },
  ],
}

export const TOP_NAV = {
  owner: [
    { to: '/owner', key: 'home', end: true },
    { to: '/owner/profile', key: 'atelier' },
    { to: '/messages', key: 'messages' },
    { to: '/profile', key: 'profile' },
    { to: '/legalisation', key: 'legalisation' },
  ],
  investor: [
    { to: '/investor', key: 'radar', end: true },
    { to: '/investor/profile', key: 'portfolio' },
    // The Circle card lives in Settings; the item only lights up when the #cercle anchor is open.
    { to: '/settings#cercle', key: 'cercle', matchHash: true },
    { to: '/messages', key: 'messages' },
    { to: '/profile', key: 'profile' },
  ],
  // Phase 3: a verifier admin only sees verification work; money, settings and insights are for the principal.
  admin: [
    { to: '/admin/verifications', key: 'verifications', badge: true },
    { to: '/admin', key: 'overview', end: true },
    { to: '/admin/insights', key: 'insights', principalOnly: true },
    { to: '/admin/money', key: 'money', principalOnly: true },
    { to: '/admin/refunds', key: 'refunds', principalOnly: true },
    { to: '/admin/settings', key: 'settings', principalOnly: true },
    { to: '/admin/payments', key: 'payments', principalOnly: true },
    { to: '/admin/users', key: 'users' },
    { to: '/admin/projects', key: 'projects' },
    { to: '/admin/reports', key: 'reports' },
  ],
}

export const PUBLIC_NAV = [
  { to: '/explore', key: 'explore' },
  { to: '/how-it-works', key: 'howItWorks' },
  { to: '/pricing', key: 'pricing' },
  { to: '/legalisation', key: 'legalisation' },
]
