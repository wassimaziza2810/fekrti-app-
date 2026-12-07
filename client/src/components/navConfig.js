import { Home, Hammer, Plus, MessageCircle, UserRound, Radar, Search, Heart, Briefcase, LayoutDashboard, Users, FolderKanban, Flag, ShieldCheck } from 'lucide-react'

// Mobile bottom nav: max 5 items per role (brief §9). `primary` renders as the raised center action.
export const BOTTOM_NAV = {
  owner: [
    { to: '/owner', key: 'home', icon: Home, end: true },
    { to: '/owner/profile', key: 'atelier', icon: Hammer },
    { to: '/owner/launch?step=1', key: 'launch', icon: Plus, primary: true },
    { to: '/messages', key: 'messages', icon: MessageCircle },
    { to: '/settings', key: 'profile', icon: UserRound },
  ],
  investor: [
    { to: '/investor', key: 'radar', icon: Radar, end: true },
    { to: '/investor?focus=search#search', key: 'search', icon: Search },
    { to: '/investor#favorites', key: 'favorites', icon: Heart },
    { to: '/messages', key: 'messages', icon: MessageCircle },
    { to: '/investor/profile', key: 'portfolio', icon: Briefcase },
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
    { to: '/legalisation', key: 'legalisation' },
  ],
  investor: [
    { to: '/investor', key: 'radar', end: true },
    { to: '/investor/profile', key: 'portfolio' },
    { to: '/messages', key: 'messages' },
  ],
  admin: [
    { to: '/admin/verifications', key: 'verifications', badge: true },
    { to: '/admin', key: 'overview', end: true },
    { to: '/admin/insights', key: 'insights' },
    { to: '/admin/money', key: 'money' },
    { to: '/admin/settings', key: 'settings' },
    { to: '/admin/payments', key: 'payments' },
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
