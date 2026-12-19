export const AUDIT_ACTION_LABELS = {
  'auth.register': 'Compte créé',
  'auth.login': 'Connexion',
  'auth.logout': 'Déconnexion',
  'organization.created': 'Organisation créée',
  'organization.updated': 'Organisation modifiée',
  'organization.deleted': 'Organisation supprimée',
  'registration_form.updated': 'Formulaire modifié',
  'event.created': 'Événement créé',
  'event.updated': 'Événement modifié',
  'event.deleted': 'Événement supprimé',
  'event_scanner_access.created': 'Code scanner créé',
  'event_scanner_access.revoked': 'Codes scanner révoqués',
  'membership.created': 'Membre ajouté',
  'membership.updated': 'Accès modifié',
  'membership.deleted': 'Membre retiré',
  'event_checker.assigned': 'Agent affecté',
  'event_checker.unassigned': 'Agent retiré',
  'registration.cancelled': 'Inscription annulée',
  'ticket.revoked': 'Billet révoqué',
  'check_in.granted': 'Accès autorisé',
  'check_in.denied': 'Accès refusé',
  'gate.created': 'Point d’accès créé',
  'gate.updated': 'Point d’accès modifié',
  'gate.deleted': 'Point d’accès supprimé',
  'scanner_device.created': 'Scanner ajouté',
  'scanner_device.updated': 'Scanner modifié',
  'scanner_device.deleted': 'Scanner supprimé',
};

export const AUDIT_TARGET_LABELS = {
  organization: 'Organisation',
  event: 'Événement',
  membership: 'Membre',
  registration_form: 'Formulaire',
  registration: 'Inscription',
  ticket: 'Billet',
  check_in: 'Check-in',
  gate: 'Point d’accès',
  scanner_device: 'Scanner',
  user: 'Compte',
};

export function getAuditActionLabel(action) {
  return AUDIT_ACTION_LABELS[action] || action;
}

export function getAuditTargetLabel(targetType) {
  return AUDIT_TARGET_LABELS[targetType] || targetType;
}
