import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CalendarDays, Ticket } from 'lucide-react';
import { ticketApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import TicketStub from '../../components/domain/TicketStub';
import { TicketStatusBadge } from '../../components/domain/StatusBadge';
import { ErrorState, Skeleton } from '../../components/ui/States';

export default function PublicTicket() {
  const { token } = useParams();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await ticketApi.verifyPublic(token);
      setTicket(data);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="mx-auto max-w-xl space-y-4"><Skeleton className="h-56 w-full rounded-3xl" /><Skeleton className="h-32 w-full" /></div>;
  if (error) return <div className="card mx-auto max-w-xl"><ErrorState message={error} onRetry={load} /></div>;
  if (!ticket) return null;

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="flex items-center gap-2 font-display text-2xl font-extrabold">
          <Ticket className="h-6 w-6 text-brand-500" /> Billet #{ticket.ticket_id}
        </h1>
        <TicketStatusBadge value={ticket.status} />
      </div>

      <TicketStub
        event={ticket.event?.title || 'Événement'}
        holder={ticket.participant?.name || 'Participant'}
        detail={ticket.event?.start_at ? formatDateTime(ticket.event.start_at) : undefined}
        value={token}
      />

      <div className="card space-y-3 p-5 text-sm">
        <div className="flex items-center justify-between">
          <span className="text-muted">Statut actuel</span>
          <TicketStatusBadge value={ticket.status} />
        </div>
        {ticket.event?.start_at && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted">Date de l’événement</span>
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CalendarDays className="h-4 w-4 text-brand-500" />
              {formatDateTime(ticket.event.start_at)}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between">
          <span className="text-muted">Émis le</span>
          <span>{formatDateTime(ticket.issued_at)}</span>
        </div>
        {ticket.revoked_at && (
          <div className="flex items-center justify-between text-rose-600">
            <span>Révoqué le</span>
            <span>{formatDateTime(ticket.revoked_at)}</span>
          </div>
        )}
      </div>

      <p className="text-center text-sm text-muted">
        <Link to="/explore" className="font-semibold text-brand-600 hover:underline">Découvrir d’autres événements</Link>
      </p>
    </div>
  );
}
