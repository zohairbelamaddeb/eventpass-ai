import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Mail, Lock, Compass, ArrowRight } from 'lucide-react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { useToast } from '../../context/ToastContext';
import { resolvePostAuthTarget, useAuth } from '../../context/AuthContext';
import { parseApiError } from '../../utils/errors';

export default function Login() {
  const toast = useToast();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fromLocation = location.state?.from;

  const onSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setFormError('');
    setSubmitting(true);
    try {
      const result = await login({ email: email.trim(), password });
      toast.success('Connexion réussie.');
      const target = resolvePostAuthTarget(fromLocation, result.mode);
      navigate(target, { replace: true });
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
      <h1 className="font-display text-3xl font-extrabold text-ink">Bon retour sur EventPass AI</h1>
      <p className="mt-2 text-muted">
        Connectez-vous avec votre compte unique pour accéder à vos billets, organiser des événements ou contrôler les accès.
      </p>

      {formError && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
          {formError}
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-8 space-y-5" noValidate>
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
          autoComplete="current-password"
          icon={Lock}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          placeholder="Votre mot de passe"
          required
        />
        <Button type="submit" size="lg" loading={submitting} className="w-full">Se connecter</Button>
      </form>

      <div className="mt-6 space-y-3 text-center text-sm text-muted">
        <p>
          Pas encore de compte ?{' '}
          <Link
            to="/register"
            state={fromLocation ? { from: fromLocation } : undefined}
            className="font-semibold text-brand-600 hover:underline"
          >
            Créer un compte
          </Link>
        </p>

        <div className="pt-2">
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-medium text-ink transition hover:border-brand-200 hover:bg-brand-50/50 hover:text-brand-600"
          >
            <Compass className="h-4 w-4 text-coral-500" />
            Explorer les événements publics sans compte
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
