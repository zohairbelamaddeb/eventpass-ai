import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Compass, QrCode, Ticket } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { meApi, publicEventApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatDateTime, formatNumber } from '../../utils/format';
import StatCard from '../../components/domain/StatCard';
import { RegistrationStatusBadge, TicketStatusBadge } from '../../components/domain/StatusBadge';
import EventAssistantChat from '../../components/domain/EventAssistantChat';
import Button from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';

export default function ParticipantDashboard() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [regsCount, setRegsCount] = useState(0);
  const [ticketsCount, setTicketsCount] = useState(0);
  const [recentRegs, setRecentRegs] = useState([]);
  const [recentTickets, setRecentTickets] = useState([]);
  const [publicEvents, setPublicEvents] = useState([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [regRes, tickRes, pubRes] = await Promise.all([
        meApi.registrations({ per_page: 4 }),
        meApi.tickets({ per_page: 4 }),
        publicEventApi.list({ per_page: 4 }),
      ]);
      setRecentRegs(regRes.data || []);
      setRegsCount(regRes.meta?.total ?? (regRes.data || []).length);
      setRecentTickets(tickRes.data || []);
      setTicketsCount(tickRes.meta?.total ?? (tickRes.data || []).length);
      setPublicEvents(pubRes.data || []);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (error) return <div className="card"><ErrorState message={error} onRetry={load} /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-3xl border border-brand-100 bg-gradient-to-r from-white via-brand-50/60 to-indigo-100/50 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
        <div>
          <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">Mon espace participant</span>
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Bonjour, {user?.name}</h2>
          <p className="mt-1 text-muted">Retrouvez vos inscriptions, vos billets QR et découvrez les prochains événements.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/explore">
            <Button variant="accent" icon={Compass}>Explorer les événements</Button>
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={CalendarDays} label="Mes inscriptions" value={formatNumber(regsCount)} loading={loading} />
        <StatCard icon={Ticket} label="Mes billets" value={formatNumber(ticketsCount)} tone="accent" loading={loading} />
        <StatCard icon={Compass} label="Événements ouverts" value={formatNumber(publicEvents.length)} hint="Catalogue public" tone="success" loading={loading} />
      </div>

      {!loading && <EventAssistantChat />}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <header className="flex items-center justify-between border-b border-line px-5 py-4">
            <h3 className="flex items-center gap-2 text-[15px] font-bold">
              <QrCode className="h-4 w-4 text-brand-500" /> Mes billets récents
            </h3>
            <Link to="/my-tickets" className="text-xs font-semibold text-brand-600 hover:underline">Tout voir</Link>
          </header>
          {loading ? (
            <div className="space-y-3 p-5">{[1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : recentTickets.length === 0 ? (
            <EmptyState
              icon={Ticket}
              title="Aucun billet pour l’instant"
              description="Inscrivez-vous à un événement public pour recevoir votre premier pass QR."
              action={<Link to="/explore"><Button size="sm">Découvrir les événements</Button></Link>}
            />
          ) : (
            <ul className="divide-y divide-line">
              {recentTickets.map((t) => (
                <li key={t.ticket_id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{t.event?.title || `Billet #${t.ticket_id}`}</p>
                    <p className="text-xs text-muted">{t.event?.start_at ? formatDateTime(t.event.start_at) : formatDateTime(t.issued_at)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <TicketStatusBadge value={t.status} />
                    <Link to="/my-tickets">
                      <Button variant="secondary" size="sm">QR Code</Button>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card overflow-hidden">
          <header className="flex items-center justify-between border-b border-line px-5 py-4">
            <h3 className="flex items-center gap-2 text-[15px] font-bold">
              <CalendarDays className="h-4 w-4 text-brand-500" /> Mes dernières inscriptions
            </h3>
            <Link to="/my-registrations" className="text-xs font-semibold text-brand-600 hover:underline">Tout voir</Link>
          </header>
          {loading ? (
            <div className="space-y-3 p-5">{[1, 2].map((i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
          ) : recentRegs.length === 0 ? (
            <EmptyState icon={CalendarDays} title="Aucune inscription" description="Vos inscriptions apparaîtront ici." />
          ) : (
            <ul className="divide-y divide-line">
              {recentRegs.map((reg) => (
                <li key={reg.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <Link to={`/e/${reg.event_id}`} className="truncate text-sm font-semibold text-ink hover:text-brand-600">
                      {reg.event?.title || `Événement #${reg.event_id}`}
                    </Link>
                    <p className="text-xs text-muted">Inscrit le {formatDateTime(reg.created_at)}</p>
                  </div>
                  <RegistrationStatusBadge value={reg.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
