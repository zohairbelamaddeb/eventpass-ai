import { useEffect, useState } from 'react';
import Modal from '../../components/ui/Modal';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import { eventApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { useToast } from '../../context/ToastContext';

const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function EventFormModal({ open, onClose, event, onSaved }) {
  const toast = useToast();
  const isEdit = Boolean(event);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState(null);
  const [coverImagePreview, setCoverImagePreview] = useState('');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [capacity, setCapacity] = useState('');
  const [status, setStatus] = useState('draft');
  const [visibility, setVisibility] = useState(true);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (event) {
      setTitle(event.title || '');
      setDescription(event.description || '');
      setCoverImage(null);
      setCoverImagePreview(event.cover_image_url || '');
      setStartAt(toLocalInput(event.start_at));
      setEndAt(toLocalInput(event.end_at));
      setCapacity(event.capacity != null ? String(event.capacity) : '');
      setStatus(event.status || 'draft');
      setVisibility(Boolean(event.visibility));
    } else {
      const start = new Date(Date.now() + 7 * 86400000);
      start.setHours(9, 0, 0, 0);
      const end = new Date(start.getTime() + 8 * 3600000);
      setTitle('');
      setDescription('');
      setCoverImage(null);
      setCoverImagePreview('');
      setStartAt(toLocalInput(start.toISOString()));
      setEndAt(toLocalInput(end.toISOString()));
      setCapacity('100');
      setStatus('published');
      setVisibility(true);
    }
  }, [open, event]);

  useEffect(() => {
    if (!coverImage) return undefined;
    const previewUrl = URL.createObjectURL(coverImage);
    setCoverImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [coverImage]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setErrors({});
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        start_at: startAt ? new Date(startAt).toISOString() : '',
        end_at: endAt ? new Date(endAt).toISOString() : '',
        capacity: capacity !== '' ? Number(capacity) : null,
        status,
        visibility,
      };
      let requestPayload = payload;
      if (coverImage) {
        requestPayload = new FormData();
        Object.entries(payload).forEach(([key, value]) => {
          requestPayload.append(key, value === null ? '' : typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
        });
        requestPayload.append('cover_image', coverImage);
      }
      const saved = isEdit ? await eventApi.update(event.id, requestPayload) : await eventApi.create(requestPayload);
      toast.success(isEdit ? 'Événement mis à jour.' : 'Événement créé.');
      onSaved?.(saved);
      onClose();
    } catch (err) {
      const parsed = parseApiError(err);
      setErrors(parsed.fieldErrors);
      toast.error(parsed.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Modifier l’événement' : 'Créer un événement'}
      subtitle="Les inscriptions publiques ne sont ouvertes que si le statut est Publié et la visibilité activée."
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <Input label="Titre" value={title} onChange={(e) => setTitle(e.target.value)} error={errors.title} required />

        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Image de couverture</label>
          {coverImagePreview && (
            <img src={coverImagePreview} alt="Aperçu de l’événement" className="mb-3 aspect-[16/7] w-full rounded-xl object-cover" />
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const selectedFile = e.target.files?.[0];
              if (selectedFile) setCoverImage(selectedFile);
            }}
            className="field file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-brand-700"
            aria-label="Choisir une image de couverture"
          />
          <p className="mt-1.5 text-xs text-muted">JPG, PNG ou WebP, 5 Mo maximum.</p>
          {errors.cover_image && <p className="mt-1 text-xs text-rose-600">{errors.cover_image}</p>}
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-ink">Description</label>
          <textarea
            rows={3}
            className="field"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Présentation de l’événement..."
          />
          {errors.description && <p className="mt-1 text-xs text-rose-600">{errors.description}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Début" type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} error={errors.start_at} required />
          <Input label="Fin" type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} error={errors.end_at} required />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Capacité maximale"
            type="number"
            min="1"
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            error={errors.capacity}
            hint="Laisser vide pour capacité illimitée."
          />
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink">Statut</label>
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="draft">Brouillon</option>
              <option value="published">Publié</option>
              <option value="archived">Archivé</option>
            </select>
            {errors.status && <p className="mt-1 text-xs text-rose-600">{errors.status}</p>}
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-canvas/50 px-4 py-3 text-sm">
          <input type="checkbox" checked={visibility} onChange={(e) => setVisibility(e.target.checked)} className="h-4 w-4 rounded border-line text-brand-600" />
          <span>Visible dans le catalogue public et ouvert aux inscriptions</span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={saving}>{isEdit ? 'Enregistrer' : 'Créer'}</Button>
        </div>
      </form>
    </Modal>
  );
}
