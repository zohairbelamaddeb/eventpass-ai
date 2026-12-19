import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock, UserRound, Ticket, CalendarPlus, Compass, ScanLine } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useToast } from '../../context/ToastContext';
import { resolvePostAuthTarget, useAuth } from '../../context/AuthContext';
import { parseApiError } from '../../utils/errors';

const PURPOSES = [
  {
    id: 'participant',
    title: 'Participer à des événements',
    desc: 'Découvrir les événements, s’inscrire et conserver vos billets QR.',
    icon: Ticket,
  },
  {
    id: 'organizer',
    title: 'Organiser des événements',
    desc: 'Créer votre espace organisateur, publier des événements et gérer les accès.',
    icon: CalendarPlus,
  },
];

export default function Register() {
  const toast = useToast();
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [purpose, setPurpose] = useState('participant');
  const [organizationName, setOrganizationName] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fromLocation = location.state?.from;

  const onSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setFormError('');
    if (purpose === 'organizer' && !organizationName.trim()) {
      setErrors({ organization_name: 'Le nom de l’organisation est obligatoire.' });
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        password,
        account_purpose: purpose,
      };
      if (purpose === 'organizer') {
        payload.organization_name = organizationName.trim();
      }

      const result = await register(payload);

      if (purpose === 'organizer') {
        const hasOrganizerWorkspace = result.organizations?.some((organization) => (
          ['owner', 'admin', 'event_manager'].includes(organization.role)
        ));
        if (hasOrganizerWorkspace) {
          toast.success('Compte créé. Bienvenue dans votre espace organisateur !');
          navigate('/dashboard', { replace: true });
        } else {
          toast.success('Compte créé. Configurez maintenant votre espace organisateur.');
          navigate('/onboarding/organization', {
            replace: true,
            state: fromLocation ? { from: fromLocation } : undefined,
          });
        }
      } else {
        toast.success('Compte créé avec succès. Bienvenue !');
        navigate(resolvePostAuthTarget(fromLocation, result.mode), { replace: true });
      }
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      if (!Object.keys(parsed.fieldErrors).length) {
        setFormError(parsed.message);
      }
      toast.error(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold text-ink">Créer votre compte</h1>
      <p className="mt-2 text-muted">
        Un compte unique pour participer aux événements ou lancer votre propre espace d’organisation.
      </p>

      {formError && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
          {formError}
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-7 space-y-5" noValidate>
        <div>
          <span className="mb-2 block text-sm font-medium text-ink">Votre objectif principal</span>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Objectif du compte">
            {PURPOSES.map(({ id, title, desc, icon: Icon }) => {
              const selected = purpose === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPurpose(id)}
                  className={`flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                    selected
                      ? 'border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20'
                      : 'border-line bg-white hover:border-brand-200'
                  }`}
                >
                  <div className={`mb-2 flex h-9 w-9 items-center justify-center rounded-xl ${
                    selected ? 'bg-brand-500 text-white' : 'bg-canvas text-muted'
                  }`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-bold text-ink">{title}</span>
                  <span className="mt-1 text-xs leading-relaxed text-muted">{desc}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-muted">
            Vous pourrez toujours participer à d’autres événements ou devenir organisateur plus tard avec ce même compte.
          </p>
          {purpose === 'participant' && (
            <div className="mt-3 flex gap-2.5 rounded-xl border border-brand-100 bg-brand-50/70 p-3 text-xs leading-relaxed text-brand-900">
              <ScanLine className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <p><span className="font-semibold">Vous rejoignez une équipe comme agent de contrôle ?</span> Créez votre compte avec cet e-mail, puis demandez à l’organisateur de vous ajouter et de vous assigner aux événements concernés.</p>
            </div>
          )}
          {purpose === 'organizer' && (
            <div className="mt-5">
              <Input
                label="Nom de l’organisation ou de l’entreprise"
                autoComplete="organization"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                error={errors.organization_name}
                hint="Ce nom est distinct de votre nom personnel et pourra être modifié plus tard."
                placeholder="Ex. Atlas Events"
                required
              />
            </div>
          )}
        </div>

        <Input
          label="Nom complet"
          autoComplete="name"
          icon={UserRound}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
          placeholder="Prénom Nom"
          required
        />
        <Input
          label="Adresse e-mail"
          type="email"
          autoComplete="email"
          icon={Mail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          placeholder="vous@exemple.com"
          required
        />
        <Input
          label="Mot de passe"
          type="password"
          autoComplete="new-password"
          icon={Lock}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          placeholder="8 caractères minimum"
          required
        />

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {purpose === 'organizer' ? 'Continuer vers mon organisation' : 'Créer mon compte'}
        </Button>
      </form>

      <div className="mt-6 space-y-2 text-center text-sm text-muted">
        <p>
          Déjà inscrit ?{' '}
          <Link
            to="/login"
            state={fromLocation ? { from: fromLocation } : undefined}
            className="font-semibold text-brand-600 hover:underline"
          >
            Se connecter
          </Link>
        </p>
        <p>
          <Link to="/explore" className="inline-flex items-center gap-1.5 font-medium text-ink/75 hover:text-brand-600 hover:underline">
            <Compass className="h-3.5 w-3.5 text-coral-500" /> Parcourir les événements publics
          </Link>
        </p>
      </div>
    </div>
  );
}
