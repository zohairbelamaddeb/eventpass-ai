// Normalise les deux formes d'erreur de l'API :
//  { status:"error", message }  et  { message, errors:{ champ:[...] } } (422)
export function parseApiError(error) {
  if (!error.response) {
    return {
      status: 0,
      message: error.code === 'ECONNABORTED'
        ? 'Le serveur met trop de temps à répondre. Réessayez dans un instant.'
        : 'Impossible de joindre le serveur. Vérifiez votre connexion.',
      fieldErrors: {},
    };
  }
  const { status, data, headers } = error.response;
  const fieldErrors = {};
  Object.entries(data?.errors || {}).forEach(([k, v]) => { fieldErrors[k] = Array.isArray(v) ? v[0] : String(v); });

  let message = data?.message;
  if (status === 429) {
    const wait = Number(headers?.['retry-after']);
    message = `Trop de tentatives.${wait ? ` Réessayez dans ${wait} s.` : ' Patientez un instant.'}`;
  } else if (status === 403) {
    message = message || "Vous n'avez pas l'autorisation d'effectuer cette action.";
  } else if (status >= 500) {
    message = 'Erreur du serveur. Réessayez ou contactez un administrateur.';
  }
  return { status, message: message || 'Une erreur est survenue.', fieldErrors };
}
