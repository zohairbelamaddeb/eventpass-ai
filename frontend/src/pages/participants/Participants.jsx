import { useCallback, useEffect, useState } from 'react';
import { Search, Users } from 'lucide-react';
import { participantApi } from '../../services/endpoints';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { parseApiError } from '../../utils/errors';
import { formatDate, formatNumber } from '../../utils/format';
import { useToast } from '../../context/ToastContext';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Pagination from '../../components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';

export default function Participants() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await participantApi.list({
        page,
        per_page: 15,
        search: debouncedSearch.trim() || undefined,
      });
      setItems(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (id) => {
    try {
      const p = await participantApi.show(id);
      setSelected(p);
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Participants</h2>
        <p className="mt-1 text-muted">Annuaire des participants inscrits dans votre organisation.</p>
      </div>

      <div className="card p-4">
        <Input
          icon={Search}
          placeholder="Rechercher par nom, e-mail ou référence..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : items.length === 0 ? (
          <EmptyState icon={Users} title="Aucun participant" description="Aucun participant enregistré pour le moment." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-5 py-3">Nom</th>
                    <th className="px-5 py-3">E-mail</th>
                    <th className="px-5 py-3">Référence</th>
                    <th className="px-5 py-3">Inscriptions</th>
                    <th className="px-5 py-3 text-right">Détail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((p) => (
                    <tr key={p.id} className="hover:bg-canvas/50">
                      <td className="px-5 py-3.5 font-semibold">{p.name}</td>
                      <td className="px-5 py-3.5 text-muted">{p.email}</td>
                      <td className="px-5 py-3.5 font-mono text-xs text-muted">{p.external_reference || '—'}</td>
                      <td className="px-5 py-3.5">{formatNumber(p.registrations_count ?? 0)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <Button variant="secondary" size="sm" onClick={() => openDetail(p.id)}>Voir</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={meta} onPageChange={setPage} />
          </>
        )}
      </div>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected?.name || 'Participant'} size="sm">
        {selected && (
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between gap-4"><dt className="text-muted">E-mail</dt><dd className="font-medium">{selected.email}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Téléphone</dt><dd className="font-medium">{selected.phone || '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Référence</dt><dd className="font-mono text-xs">{selected.external_reference || '—'}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Inscriptions</dt><dd className="font-semibold">{formatNumber(selected.registrations_count ?? 0)}</dd></div>
            <div className="flex justify-between gap-4"><dt className="text-muted">Créé le</dt><dd>{formatDate(selected.created_at)}</dd></div>
          </dl>
        )}
      </Modal>
    </div>
  );
}
