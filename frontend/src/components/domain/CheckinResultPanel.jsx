import { CheckCircle2, Repeat2, Ban, XCircle, ScanLine } from 'lucide-react';

// Rendu visuel d'une réponse du serveur. Le panneau n'autorise rien : il affiche ce que l'API a décidé.
const STATES = {
  idle: { icon: ScanLine, title: 'Prêt à scanner', hint: 'Présentez un QR code devant la caméra.', cls: 'bg-white text-ink border-line', iconCls: 'bg-brand-50 text-brand-500' },
  granted: { icon: CheckCircle2, title: 'Accès autorisé', hint: 'Entrée enregistrée.', cls: 'bg-emerald-500 text-white border-emerald-500', iconCls: 'bg-white/20 text-white' },
  used: { icon: Repeat2, title: 'Déjà utilisé', hint: 'Ce billet a déjà servi à entrer.', cls: 'bg-amber-400 text-ink border-amber-400', iconCls: 'bg-ink/10 text-ink' },
  revoked: { icon: Ban, title: 'Billet révoqué', hint: 'Ce billet n’est plus valable.', cls: 'bg-rose-600 text-white border-rose-600', iconCls: 'bg-white/20 text-white' },
  invalid: { icon: XCircle, title: 'Billet invalide', hint: 'Billet inconnu ou d’un autre événement.', cls: 'bg-ink text-white border-ink', iconCls: 'bg-white/15 text-white' },
};

export default function CheckinResultPanel({ state = 'idle', name, message }) {
  const S = STATES[state];
  return (
    <div key={state} className={`animate-result-pop rounded-3xl border p-8 text-center ${S.cls}`} role="status">
      <span className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${S.iconCls}`}><S.icon className="h-10 w-10" /></span>
      <h3 className="mt-5 font-display text-3xl font-extrabold">{S.title}</h3>
      {name && <p className="mt-2 text-xl font-semibold">{name}</p>}
      <p className={`mt-2 text-sm ${state === 'idle' ? 'text-muted' : 'opacity-90'}`}>{message || S.hint}</p>
    </div>
  );
}
