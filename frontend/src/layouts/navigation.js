import {
  LayoutDashboard,
  CalendarDays,
  Users,
  ScanLine,
  Building2,
  UsersRound,
  BarChart3,
  ShieldCheck,
  Compass,
  Ticket,
  User,
  Home,
} from 'lucide-react';

export const NAV_GROUPS = [
  {
    id: 'participant',
    workspace: 'participant',
    label: 'Mon espace participant',
    items: [
      { to: '/participant', label: 'Accueil', icon: Home, end: true },
      { to: '/explore', label: 'Découvrir les événements', icon: Compass },
      { to: '/my-registrations', label: 'Mes inscriptions', icon: CalendarDays },
      { to: '/my-tickets', label: 'Mes billets QR', icon: Ticket },
      { to: '/profile', label: 'Mon profil', icon: User },
    ],
  },
  {
    id: 'checker',
    workspace: 'checker',
    label: 'Contrôle d’accès',
    items: [
      { to: '/checker', label: 'Tableau de bord', icon: LayoutDashboard, end: true, permission: 'events.view' },
      { to: '/checkin', label: 'Scanner des billets', icon: ScanLine, permission: 'checkin.scan', accent: true },
      { to: '/profile', label: 'Mon profil', icon: User },
    ],
  },
  {
    id: 'organizer-main',
    workspace: 'organizer',
    label: 'Gestion',
    items: [
      { to: '/dashboard', label: 'Tableau de bord', icon: LayoutDashboard, end: true, permission: 'stats.view' },
      { to: '/events', label: 'Événements', icon: CalendarDays, permission: 'events.view' },
      { to: '/participants', label: 'Participants', icon: Users, permission: 'participants.view' },
      { to: '/checkin', label: 'Check-in', icon: ScanLine, permission: 'checkin.scan', accent: true },
    ],
  },
  {
    id: 'organizer-org',
    workspace: 'organizer',
    label: 'Organisation',
    items: [
      { to: '/organization', label: 'Paramètres', icon: Building2, end: true, permission: 'org.update' },
      { to: '/organization/members', label: 'Équipe & Rôles', icon: UsersRound, permission: 'members.view' },
    ],
  },
  {
    id: 'organizer-analytics',
    workspace: 'organizer',
    label: 'Analyse',
    items: [
      { to: '/stats', label: 'Statistiques', icon: BarChart3, permission: 'stats.view' },
      { to: '/audit', label: 'Journal d’audit', icon: ShieldCheck, permission: 'audit.view' },
    ],
  },
];

export const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export const MOBILE_TABS_BY_MODE = {
  participant: ['/participant', '/explore', '/my-tickets', '/profile'],
  organizer: ['/dashboard', '/events', '/checkin'],
  checker: ['/checker', '/checkin'],
};
