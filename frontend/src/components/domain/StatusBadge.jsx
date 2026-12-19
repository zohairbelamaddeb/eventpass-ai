import Badge from '../ui/Badge';
import { ROLES } from '../../utils/permissions';

const EVENT = { draft: ['neutral', 'Brouillon'], published: ['success', 'Publié'], archived: ['warning', 'Archivé'] };
const TICKET = { valid: ['success', 'Valide'], used: ['neutral', 'Utilisé'], revoked: ['danger', 'Révoqué'] };
const REGISTRATION = { confirmed: ['success', 'Confirmée'], pending: ['warning', 'En attente'], cancelled: ['danger', 'Annulée'], attended: ['brand', 'Présent'] };
const MEMBER = { active: ['success', 'Actif'], invited: ['warning', 'Invité'], suspended: ['danger', 'Suspendu'] };
const ROLE_TONE = { owner: 'accent', admin: 'brand', event_manager: 'brand', checkin_staff: 'neutral', participant: 'neutral' };

const make = (map) => function StatusBadge({ value }) {
  const [tone, label] = map[value] || ['neutral', value ?? '—'];
  return <Badge tone={tone}>{label}</Badge>;
};

export const EventStatusBadge = make(EVENT);
export const TicketStatusBadge = make(TICKET);
export const RegistrationStatusBadge = make(REGISTRATION);
export const MemberStatusBadge = make(MEMBER);
export const RoleBadge = ({ role }) => <Badge tone={ROLE_TONE[role] || 'neutral'} dot={false}>{ROLES[role] || role}</Badge>;
