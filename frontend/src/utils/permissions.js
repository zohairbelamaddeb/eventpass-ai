export const WORKSPACE_LABELS = {
  participant: 'Participant',
  organizer: 'Organisateur',
  checker: 'Agent de contrôle',
};

// Libellés des 5 rôles réels du backend (utilisés dans Membres & Badges).
export const BACKEND_ROLES = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  event_manager: 'Gestionnaire d’événements',
  checkin_staff: 'Agent de contrôle',
  participant: 'Participant',
};

// Alias conservé pour la compatibilité des écrans existants (Members, StatusBadge).
export const ROLES = BACKEND_ROLES;

const ORGANIZERS = ['owner', 'admin', 'event_manager'];

// Mappage précis aligné sur les Policies et Contrôleurs Laravel.
export const PERMISSIONS = {
  'org.update': ['owner', 'admin'],
  'org.delete': ['owner'],
  'members.view': ORGANIZERS,
  'members.write': ['owner', 'admin'],
  'events.view': [...ORGANIZERS, 'checkin_staff'],
  'events.write': ORGANIZERS,
  'forms.write': ORGANIZERS,
  'registrations.view': [...ORGANIZERS, 'checkin_staff'],
  'registrations.cancel': ORGANIZERS,
  'participants.view': [...ORGANIZERS, 'checkin_staff'],
  'tickets.view': ORGANIZERS,
  'tickets.revoke': ORGANIZERS,
  'gates.view': [...ORGANIZERS, 'checkin_staff'],
  'gates.write': ORGANIZERS,
  'checkin.scan': [...ORGANIZERS, 'checkin_staff'],
  'stats.view': ORGANIZERS,
  'audit.view': ['owner', 'admin'],
};

// Traduction du rôle backend vers l'un des 3 espaces utilisateur.
export const translateRole = (backendRole) => {
  if (ORGANIZERS.includes(backendRole)) return 'organizer';
  if (backendRole === 'checkin_staff') return 'checker';
  if (backendRole === 'participant') return 'participant';
  return null;
};

export const can = (backendRole, permission) => {
  if (!backendRole) return false;
  return (PERMISSIONS[permission] || []).includes(backendRole);
};
