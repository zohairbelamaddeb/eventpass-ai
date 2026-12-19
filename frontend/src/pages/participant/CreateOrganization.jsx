import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { orgApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';

const slugify = (s) => s
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

export default function CreateOrganization() {
  const { user, refreshProfile, organizations, switchWorkspace } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [tagline, setTagline] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#4F46E5');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  const handleNameChange = (e) => {
    const val = e.target.value;
    setName(val);
    setSlug(`${slugify(val) || 'organisation'}-${user?.id || 'new'}`);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setFormError('');
    setCreating(true);

    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim(),
      };
      if (tagline.trim() || primaryColor !== '#4F46E5') {
        payload.branding_settings = {
          tagline: tagline.trim() || null,
          primary_color: primaryColor,
        };
      }

      const created = await orgApi.create(payload);
      await refreshProfile('organizer', created.id);

      toast.success(`Organisation « ${created.name} » créée. Bienvenue dans votre espace organisateur !`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      if (!Object.keys(parsed.fieldErrors).length) setFormError(parsed.message);
      toast.error(parsed.message);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl py-4 space-y-6">
      <div className="card p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-ink">Créer mon espace organisateur</h1>
            <p className="mt-1 text-sm text-muted">
              Configurez votre organisation pour commencer à publier des événements. Aucun statut d’entreprise ni équipe préalable n’est requis : vous pouvez gérer vos événements seul ou inviter des membres plus tard.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/40 p-4 text-xs text-ink/80">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <p>
            Vous créez ici uniquement votre organisation. Les informations de votre premier événement (dates, capacité, formulaire d’inscription) seront saisies ensuite dans l’onglet Événements.
          </p>
        </div>

        {formError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
            {formError}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <Input
            label="Nom de l’organisation *"
            placeholder="Ex : Club Tech Casablanca ou Mon Atelier"
            value={name}
            onChange={handleNameChange}
            error={errors.name}
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Slogan / Description courte (optionnel)"
              placeholder="Ex : Conférences & Meetups"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-ink">Couleur d’accent (optionnel)</label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-10 w-14 cursor-pointer rounded-xl border border-line bg-white p-1"
                  aria-label="Couleur principale"
                />
                <span className="font-mono text-sm text-muted">{primaryColor}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-4">
            <Button
              variant="secondary"
              type="button"
              onClick={() => {
                switchWorkspace('participant');
                navigate('/participant', { replace: true });
              }}
            >
              Accéder à mon espace participant
            </Button>
            {organizations.length > 0 && (
              <Button
                variant="secondary"
                type="button"
                onClick={() => navigate('/dashboard')}
              >
                Annuler
              </Button>
            )}
            <Button type="submit" loading={creating}>
              Créer mon organisation
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
