import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QrCode, Ticket, ExternalLink } from 'lucide-react';
import { meApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import Pagination from '../../components/ui/Pagination';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import TicketStub from '../../components/domain/TicketStub';
import { TicketStatusBadge } from '../../components/domain/StatusBadge';

export default function MyTickets() {
  const [tickets, setTickets] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedTicket, setSelectedTicket] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await meApi.tickets({ page, per_page: 10 });
      setTickets(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="card p-6 space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;
  if (error) return <div className="card"><ErrorState message={error} onRetry={load} /></div>;
  if (tickets.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={Ticket}
          title="Aucun billet"
          description="Vous ne disposez d’aucun billet pour le moment."
          action={<Link to="/explore"><Button size="sm">Explorer les événements</Button></Link>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Mes billets QR</h2>
        <p className="mt-1 text-muted">Présentez votre QR Code à l’entrée de l’événement lors du contrôle.</p>
      </div>

      <div className="card overflow-hidden">
        <div className="divide-y divide-line">
          {tickets.map((ticket) => (
            <div key={ticket.ticket_id} className="flex flex-wrap items-center justify-between gap-4 p-5">
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-ink">{ticket.event?.title || `Billet #${ticket.ticket_id}`}</p>
                <p className="text-xs text-muted">
                  Émis le {formatDateTime(ticket.issued_at)}
                  {ticket.event?.start_at ? ` · Événement : ${formatDateTime(ticket.event.start_at)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <TicketStatusBadge value={ticket.status} />
                {ticket.qr_token ? (
                  <Button variant="secondary" size="sm" icon={QrCode} onClick={() => setSelectedTicket(ticket)}>
                    Afficher QR
                  </Button>
                ) : (
                  <span className="text-xs text-muted">QR envoyé par e-mail</span>
                )}
              </div>
            </div>
          ))}
        </div>
        <Pagination meta={meta} onPageChange={setPage} />
      </div>

      <Modal
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicket(null)}
        title={`Billet #${selectedTicket?.ticket_id || ''}`}
        subtitle={selectedTicket?.event?.title || ''}
      >
        {selectedTicket && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-ink p-4">
              <TicketStub
                event={selectedTicket.event?.title || 'Événement'}
                holder={selectedTicket.participant?.name || 'Participant'}
                detail={selectedTicket.event?.start_at ? formatDateTime(selectedTicket.event.start_at) : undefined}
                value={selectedTicket.qr_token}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-muted">
              <span>Statut : <TicketStatusBadge value={selectedTicket.status} /></span>
              <Link to={`/ticket/${encodeURIComponent(selectedTicket.qr_token)}`} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline">
                Ouvrir le pass public <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
