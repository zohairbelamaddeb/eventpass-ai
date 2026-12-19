import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CalendarDays, CheckCircle2, Copy, ExternalLink, LogIn, Mail, Phone, Ticket, UserPlus, UserRound } from 'lucide-react';
import { formApi, publicEventApi } from '../../services/endpoints';
import { useAuth } from '../../context/AuthContext';
import { parseApiError } from '../../utils/errors';
import { formatDateTime, formatNumber } from '../../utils/format';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Badge from '../../components/ui/Badge';
import TicketStub from '../../components/domain/TicketStub';
import EventAssistantChat from '../../components/domain/EventAssistantChat';
import { ErrorState, Skeleton } from '../../components/ui/States';

function DynamicField({ field, value, onChange, error }) {
  const label = (
    <span className="mb-1.5 block text-sm font-medium text-ink">
      {field.label || field.name}
      {field.required && <span className="ml-1 text-rose-500">*</span>}
    </span>
  );

  switch (field.type) {
    case 'textarea':
      return (
        <div>
          <label className="block">{label}</label>
          <textarea
            rows={3}
            className={`field ${error ? 'border-rose-400' : ''}`}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            required={field.required}
          />
          {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
      );

    case 'boolean':
    case 'checkbox':
      return (
        <div>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-canvas/40 px-4 py-3 text-sm">
            <input
              type="checkbox"
              checked={Boolean(value)}
              onChange={(e) => onChange(e.target.checked)}
              className="h-4 w-4 rounded border-line text-brand-600"
            />
            <span>
              {field.label || field.name}
              {field.required && <span className="ml-1 text-rose-500">*</span>}
            </span>
          </label>
          {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
      );

    case 'select':
      return (
        <div>
          <label className="block">{label}</label>
          <select
            className={`field ${error ? 'border-rose-400' : ''}`}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            required={field.required}
          >
            <option value="">Sélectionner une option...</option>
            {(field.options || []).map((opt) => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
          {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
      );

    case 'radio':
      return (
        <div>
          {label}
          <div className="flex flex-wrap gap-3">
            {(field.options || []).map((opt) => (
              <label key={opt} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-3.5 py-2 text-sm">
                <input
                  type="radio"
                  name={field.name}
                  checked={value === opt}
                  onChange={() => onChange(opt)}
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
          {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
      );

    case 'multiselect': {
      const selected = Array.isArray(value) ? value : [];
      const toggle = (opt) => {
        if (selected.includes(opt)) onChange(selected.filter((x) => x !== opt));
        else onChange([...selected, opt]);
      };
      return (
        <div>
          {label}
          <div className="flex flex-wrap gap-2">
            {(field.options || []).map((opt) => (
              <label key={opt} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm">
                <input type="checkbox" checked={selected.includes(opt)} onChange={() => toggle(opt)} />
                <span>{opt}</span>
              </label>
            ))}
          </div>
          {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
        </div>
      );
    }

    case 'integer':
    case 'number':
      return (
        <Input
          label={`${field.label || field.name}${field.required ? ' *' : ''}`}
          type="number"
          step={field.type === 'integer' ? '1' : 'any'}
          min={field.min}
          max={field.max}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          error={error}
          required={field.required}
        />
      );

    default:
      return (
        <Input
          label={`${field.label || field.name}${field.required ? ' *' : ''}`}
          type={field.type === 'email' ? 'email' : 'text'}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          error={error}
          required={field.required}
        />
      );
  }
}

export default function PublicEventRegister() {
  const { id } = useParams();
  const location = useLocation();
  const toast = useToast();
  const { isAuthenticated, user } = useAuth();

  const [event, setEvent] = useState(null);
  const [schemaFields, setSchemaFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [externalRef, setExternalRef] = useState('');
  const [answers, setAnswers] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [issuedTicket, setIssuedTicket] = useState(null);

  useEffect(() => {
    if (isAuthenticated && user) {
      setName((prev) => prev || user.name || '');
      setEmail((prev) => prev || user.email || '');
    }
  }, [isAuthenticated, user]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const ev = await publicEventApi.show(id);
      setEvent(ev);
      try {
        const form = await formApi.getPublic(id);
        setSchemaFields(form?.schema_json?.fields || []);
      } catch (formErr) {
        if (formErr.response?.status !== 404) {
          throw formErr;
        }
        setSchemaFields([]);
      }
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || null,
        external_reference: externalRef.trim() || null,
      };
      if (schemaFields.length > 0) {
        const cleaned = {};
        schemaFields.forEach((f) => {
          const val = answers[f.name];
          if (f.type === 'boolean' || f.type === 'checkbox') {
            cleaned[f.name] = Boolean(val);
          } else if (val !== undefined && val !== '') {
            cleaned[f.name] = val;
          }
        });
        payload.answers = cleaned;
      }

      const res = await publicEventApi.register(id, payload);
      setIssuedTicket({
        token: res.ticket_token,
        holder: name.trim(),
        registration: res.registration,
      });
      toast.success('Inscription confirmée ! Votre pass QR est prêt.');
    } catch (err) {
      const parsed = parseApiError(err);
      setFieldErrors(parsed.fieldErrors);
      if (!Object.keys(parsed.fieldErrors).length) {
        setFormError(parsed.message);
      }
      toast.error(parsed.message);
    } finally {
      setSubmitting(false);
    }
  };

  const copyToken = async () => {
    if (!issuedTicket?.token) return;
    try {
      await navigator.clipboard?.writeText(issuedTicket.token);
      toast.success('Token du billet copié.');
    } catch {
      toast.info('Copiez le token affiché ci-dessous manuellement.');
    }
  };

  if (loading) return <div className="mx-auto max-w-2xl space-y-4"><Skeleton className="h-32 w-full" /><Skeleton className="h-80 w-full" /></div>;
  if (error) return <div className="card mx-auto max-w-2xl"><ErrorState message={error} onRetry={load} /></div>;
  if (!event) return null;

  if (issuedTicket) {
    return (
      <div className="mx-auto max-w-xl space-y-6">
        <div className="card border-emerald-200 bg-emerald-50/50 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h1 className="mt-3 font-display text-2xl font-extrabold text-ink">Inscription confirmée</h1>
          <p className="mt-1 text-sm text-muted">
            Conservez précieusement votre billet ci-dessous : le jeton brut n’est affiché qu’une seule fois.
          </p>
        </div>

        <TicketStub
          event={event.title}
          holder={issuedTicket.holder}
          detail={formatDateTime(event.start_at)}
          value={issuedTicket.token}
        />

        <div className="card space-y-3 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Jeton du billet (QR)</p>
          <p className="break-all rounded-xl bg-canvas px-3.5 py-2.5 font-mono text-xs text-ink">{issuedTicket.token}</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="secondary" size="sm" icon={Copy} onClick={copyToken}>Copier le token</Button>
            <Link to={`/ticket/${encodeURIComponent(issuedTicket.token)}`}>
              <Button size="sm" icon={ExternalLink}>Ouvrir la page du billet</Button>
            </Link>
            <Link to="/my-tickets">
              <Button variant="secondary" size="sm" icon={Ticket}>Mes billets</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="card p-6 sm:p-8">
        {event.cover_image_url && (
          <img src={event.cover_image_url} alt={event.title} className="mb-6 aspect-[16/8] w-full rounded-2xl object-cover" />
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge tone="success">Inscriptions ouvertes</Badge>
          {event.remaining_capacity != null && (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-muted">
              <Ticket className="h-4 w-4 text-coral-500" /> {formatNumber(event.remaining_capacity)} place(s) restante(s)
            </span>
          )}
        </div>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-ink">{event.title}</h1>
        <p className="mt-2 inline-flex items-center gap-2 text-sm font-medium text-brand-600">
          <CalendarDays className="h-4 w-4" /> {formatDateTime(event.start_at)} → {formatDateTime(event.end_at)}
        </p>
        {event.description && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted">{event.description}</p>}
      </section>

      <EventAssistantChat event={event} />

      <section className="card p-6 sm:p-8">
        <h2 className="font-display text-xl font-bold">Formulaire d’inscription</h2>
        <p className="mt-1 text-sm text-muted">
          {isAuthenticated
            ? 'Renseignez vos informations pour générer votre billet QR personnel.'
            : 'Une connexion ou création de compte participant est requise pour finaliser votre inscription.'}
        </p>

        {!isAuthenticated ? (
          <div className="mt-6 rounded-2xl border border-brand-100 bg-brand-50/40 p-6 text-center space-y-4">
            <p className="text-sm font-medium text-ink">
              Connectez-vous avec votre compte unique (ou créez un compte gratuitement) pour obtenir votre billet QR sécurisé.
            </p>
            {schemaFields.length > 0 && (
              <p className="text-xs text-muted">
                Ce formulaire comporte {schemaFields.length} question(s) complémentaire(s) demandée(s) après connexion.
              </p>
            )}
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              <Link
                to="/login"
                state={{ from: { pathname: location.pathname, search: '?register=1' } }}
              >
                <Button icon={LogIn}>Se connecter pour s’inscrire</Button>
              </Link>
              <Link
                to="/register"
                state={{ from: { pathname: location.pathname, search: '?register=1' } }}
              >
                <Button variant="secondary" icon={UserPlus}>Créer un compte participant</Button>
              </Link>
            </div>
          </div>
        ) : (
          <>
            {formError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
                {formError}
              </div>
            )}

            <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
              <Input
                label="Nom complet *"
                icon={UserRound}
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={fieldErrors.name}
                required
              />
              <Input
                label="Adresse e-mail *"
                type="email"
                icon={Mail}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={fieldErrors.email}
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Téléphone"
                  icon={Phone}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  error={fieldErrors.phone}
                />
                <Input
                  label="Référence (étudiant, employé…)"
                  value={externalRef}
                  onChange={(e) => setExternalRef(e.target.value)}
                  error={fieldErrors.external_reference}
                />
              </div>

              {schemaFields.length > 0 && (
                <div className="space-y-4 border-t border-line pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Informations complémentaires</p>
                  {schemaFields.map((field) => (
                    <DynamicField
                      key={field.name}
                      field={field}
                      value={answers[field.name]}
                      onChange={(val) => setAnswers((prev) => ({ ...prev, [field.name]: val }))}
                      error={fieldErrors[`answers.${field.name}`]}
                    />
                  ))}
                </div>
              )}

              <div className="pt-2">
                <Button type="submit" variant="accent" size="lg" loading={submitting} className="w-full">
                  Confirmer mon inscription
                </Button>
              </div>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
