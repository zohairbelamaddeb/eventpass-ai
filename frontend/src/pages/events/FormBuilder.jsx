import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { formApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { useToast } from '../../context/ToastContext';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { ErrorState, Skeleton } from '../../components/ui/States';

const FIELD_TYPES = [
  { value: 'text', label: 'Texte court (text)' },
  { value: 'textarea', label: 'Texte long (textarea)' },
  { value: 'email', label: 'Adresse e-mail (email)' },
  { value: 'integer', label: 'Nombre entier (integer)' },
  { value: 'number', label: 'Nombre décimal (number)' },
  { value: 'boolean', label: 'Case à cocher Oui/Non (boolean)' },
  { value: 'select', label: 'Liste déroulante (select)' },
  { value: 'radio', label: 'Choix unique (radio)' },
  { value: 'multiselect', label: 'Choix multiples (multiselect)' },
];

const CHOICE_TYPES = ['select', 'radio', 'multiselect'];

const toSlugName = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const makeUid = () => `fld_${Math.random().toString(36).slice(2, 10)}`;

export default function FormBuilder({ eventId, canEdit }) {
  const toast = useToast();
  const [fields, setFields] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setFormError('');
    try {
      const form = await formApi.getManage(eventId);
      const rawFields = form?.schema_json?.fields || [];
      setFields(rawFields.map((f) => ({
        _uid: makeUid(),
        name: f.name || '',
        label: f.label || f.name || '',
        type: f.type || 'text',
        required: Boolean(f.required),
        min: f.min ?? '',
        max: f.max ?? '',
        optionsText: Array.isArray(f.options) ? f.options.join(', ') : '',
      })));
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { load(); }, [load]);

  const addField = () => {
    setFormError('');
    setFields((prev) => [
      ...prev,
      { _uid: makeUid(), name: `champ_${prev.length + 1}`, label: `Champ ${prev.length + 1}`, type: 'text', required: false, min: '', max: '', optionsText: '' },
    ]);
  };

  const updateField = (idx, patch) => {
    setFields((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  };

  const removeField = (idx) => {
    setFields((prev) => prev.filter((_, i) => i !== idx));
  };

  const moveField = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= fields.length) return;
    setFields((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const onSave = async () => {
    setFormError('');
    const seenNames = new Set();
    for (let i = 0; i < fields.length; i += 1) {
      const f = fields[i];
      const key = toSlugName(f.name || f.label);
      if (!key) {
        const msg = `Le champ #${i + 1} doit avoir une clé technique valide.`;
        setFormError(msg);
        toast.error(msg);
        return;
      }
      if (seenNames.has(key)) {
        const msg = `La clé « ${key} » est utilisée plusieurs fois.`;
        setFormError(msg);
        toast.error(msg);
        return;
      }
      seenNames.add(key);
      if (CHOICE_TYPES.includes(f.type)) {
        const opts = f.optionsText.split(',').map((o) => o.trim()).filter(Boolean);
        if (!opts.length) {
          const msg = `Le champ « ${f.label || key} » nécessite au moins une option.`;
          setFormError(msg);
          toast.error(msg);
          return;
        }
      }
    }

    setSaving(true);
    try {
      const formatted = fields.map((f) => {
        const entry = {
          name: toSlugName(f.name || f.label),
          label: f.label.trim() || f.name.trim(),
          type: f.type,
          required: Boolean(f.required),
        };
        if (f.min !== '' && f.min != null) entry.min = Number(f.min);
        if (f.max !== '' && f.max != null) entry.max = Number(f.max);
        if (CHOICE_TYPES.includes(f.type)) {
          entry.options = f.optionsText.split(',').map((o) => o.trim()).filter(Boolean);
        }
        return entry;
      });
      await formApi.save(eventId, { fields: formatted });
      toast.success('Formulaire d’inscription enregistré.');
      load();
    } catch (err) {
      const parsed = parseApiError(err);
      setFormError(parsed.message);
      toast.error(parsed.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-24 w-full" />)}</div>;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold">Champs personnalisés</h3>
          <p className="text-sm text-muted">Nom, e-mail et téléphone sont déjà demandés par défaut. Ajoutez ici les questions propres à cet événement.</p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" icon={Plus} onClick={addField}>Ajouter un champ</Button>
            <Button size="sm" icon={Save} loading={saving} onClick={onSave}>Enregistrer le schéma</Button>
          </div>
        )}
      </div>

      {formError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
          {formError}
        </div>
      )}

      {fields.length === 0 ? (
        <div className="card p-8 text-center text-sm text-muted">
          Aucun champ personnalisé défini. Les participants rempliront uniquement les champs de base (nom, e-mail, téléphone).
        </div>
      ) : (
        <div className="space-y-4">
          {fields.map((field, idx) => (
            <div key={field._uid} className="card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                <span className="font-mono text-xs font-semibold text-brand-600">#{idx + 1} · {field.name || 'nouveau_champ'}</span>
                {canEdit && (
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" icon={ArrowUp} disabled={idx === 0} onClick={() => moveField(idx, -1)} aria-label="Monter" />
                    <Button variant="ghost" size="sm" icon={ArrowDown} disabled={idx === fields.length - 1} onClick={() => moveField(idx, 1)} aria-label="Descendre" />
                    <Button variant="ghost" size="sm" icon={Trash2} className="text-rose-600" onClick={() => removeField(idx)} aria-label="Supprimer" />
                  </div>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Libellé affiché"
                  value={field.label}
                  disabled={!canEdit}
                  onChange={(e) => updateField(idx, { label: e.target.value })}
                  placeholder="Ex : Taille de T-shirt"
                />
                <Input
                  label="Clé technique (alpha_dash)"
                  value={field.name}
                  disabled={!canEdit}
                  onChange={(e) => updateField(idx, { name: toSlugName(e.target.value) })}
                  placeholder="Ex : t_shirt_size"
                />
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-ink">Type</label>
                  <select
                    className="field"
                    value={field.type}
                    disabled={!canEdit}
                    onChange={(e) => updateField(idx, { type: e.target.value })}
                  >
                    {FIELD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Input
                  label="Min (longueur ou valeur)"
                  type="number"
                  min="0"
                  disabled={!canEdit}
                  value={field.min}
                  onChange={(e) => updateField(idx, { min: e.target.value })}
                />
                <Input
                  label="Max (longueur ou valeur)"
                  type="number"
                  min="1"
                  disabled={!canEdit}
                  value={field.max}
                  onChange={(e) => updateField(idx, { max: e.target.value })}
                />
                <label className="flex items-center gap-2.5 self-end pb-2.5 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={field.required}
                    disabled={!canEdit}
                    onChange={(e) => updateField(idx, { required: e.target.checked })}
                    className="h-4 w-4 rounded border-line text-brand-600"
                  />
                  Champ obligatoire
                </label>
              </div>

              {CHOICE_TYPES.includes(field.type) && (
                <Input
                  label="Options autorisées (séparées par des virgules)"
                  value={field.optionsText}
                  disabled={!canEdit}
                  onChange={(e) => updateField(idx, { optionsText: e.target.value })}
                  placeholder="S, M, L, XL"
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
