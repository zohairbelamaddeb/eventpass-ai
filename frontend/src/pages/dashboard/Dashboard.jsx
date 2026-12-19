import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, BarChart3, CalendarClock, CalendarDays, Percent, Plus, ScanLine, Ticket, Users } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { auditApi, eventApi, participantApi } from '../../services/endpoints';
import { can } from '../../utils/permissions';
import { parseApiError } from '../../utils/errors';
import { formatDateTime, formatNumber } from '../../utils/format';
import { getAuditActionLabel, getAuditTargetLabel } from '../../utils/auditLabels';
import StatCard from '../../components/domain/StatCard';
import { EventStatusBadge } from '../../components/domain/StatusBadge';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import EventFormModal from '../events/EventFormModal';

function Panel({ title, icon: Icon, action, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      <header className="flex items-center justify-between gap-2 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2">
          <Icon className="h-[18px] w-[18px] text-brand-500" />
          <h2 className="text-[15px] font-bold">{title}</h2>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { activeOrg, activeRole } = useAuth();
  const canCreateEvent = can(activeRole, 'events.write');
  const canViewParticipants = can(activeRole, 'participants.view');
  const canViewAudit = can(activeRole, 'audit.view');
  const canScan = can(activeRole, 'checkin.scan');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [events, setEvents] = useState([]);
  const [totalEvents, setTotalEvents] = useState(0);
  const [totalParticipants, setTotalParticipants] = useState(null);
  const [logs, setLogs] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);

  const load = useCallback(async () => {
    if (!activeOrg) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const evRes = await eventApi.list({ per_page: 20 });
      setEvents(evRes.data || []);
      setTotalEvents(evRes.meta?.total ?? (evRes.data || []).length);

      if (canViewParticipants) {
        const pRes = await participantApi.list({ per_page: 1 });
        setTotalParticipants(pRes.meta?.total ?? 0);
      }
      if (canViewAudit) {
        const aRes = await auditApi.list({ per_page: 6 });
        setLogs(aRes.data || []);
      }
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeOrg, canViewParticipants, canViewAudit]);

  useEffect(() => { load(); }, [load]);

  const totalRegistrations = events.reduce((acc, ev) => acc + (ev.registrations_count ?? 0), 0);
  const totalCheckins = events.reduce((acc, ev) => acc + (ev.check_ins_count ?? 0), 0);
  const attendanceRate = totalRegistrations > 0 ? `${((totalCheckins / totalRegistrations) * 100).toFixed(1)}%` : '0%';

  const chartData = events.slice(0, 6).map((ev) => ({
    name: ev.title.length > 16 ? `${ev.title.slice(0, 15)}…` : ev.title,
    Inscriptions: ev.registrations_count ?? 0,
    Entrees: ev.check_ins_count ?? 0,
  }));
  const hasChartActivity = chartData.some((event) => event.Inscriptions > 0 || event.Entrees > 0);

  const upcomingEvents = events
    .filter((ev) => ev.status !== 'archived' && new Date(ev.end_at) > new Date())
    .slice(0, 5);

  if (error) return <div className="card"><ErrorState message={error} onRetry={load} /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-3xl border border-brand-100 bg-gradient-to-r from-white via-brand-50/60 to-indigo-100/50 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
        <div>
          <span className="inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-100">Espace organisateur</span>
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Tableau de bord organisateur</h2>
          <p className="mt-1 text-muted">
            Activité de <span className="font-semibold text-ink">{activeOrg?.name || 'votre organisation'}</span>.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreateEvent && (
            <Button variant="accent" icon={Plus} onClick={() => setCreateOpen(true)}>Nouvel événement</Button>
          )}
          <Link to="/events">
            <Button variant="secondary">Gérer les événements</Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/events" className="block rounded-2xl transition hover:ring-2 hover:ring-brand-200">
          <StatCard icon={CalendarDays} label="Événements" value={formatNumber(totalEvents)} hint="Publiés, brouillons et archivés" loading={loading} tone="brand" />
        </Link>
        <Link to={canViewParticipants ? '/participants' : '/events'} className="block rounded-2xl transition hover:ring-2 hover:ring-brand-200">
          <StatCard icon={Ticket} label="Inscriptions" value={formatNumber(totalRegistrations)} hint="Sur les événements récents" loading={loading} tone="accent" />
        </Link>
        <Link to={canScan ? '/checkin' : '/stats'} className="block rounded-2xl transition hover:ring-2 hover:ring-brand-200">
          <StatCard icon={ScanLine} label="Entrées enregistrées" value={formatNumber(totalCheckins)} hint="Check-ins validés" loading={loading} tone="success" />
        </Link>
        <Link to={canViewParticipants ? '/participants' : '/stats'} className="block rounded-2xl transition hover:ring-2 hover:ring-brand-200">
          <StatCard icon={canViewParticipants ? Users : Percent} label={canViewParticipants ? 'Participants uniques' : 'Taux de présence'} value={canViewParticipants ? (totalParticipants != null ? formatNumber(totalParticipants) : '—') : attendanceRate} hint={`Présence : ${attendanceRate}`} loading={loading} tone="amber" />
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title="Inscriptions & scans par événement"
          icon={BarChart3}
          className="lg:col-span-2"
          action={(
            <Link to="/stats" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
              Statistiques <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        >
          {loading ? (
            <div className="p-5"><Skeleton className="h-64 w-full" /></div>
          ) : chartData.length === 0 ? (
            <EmptyState icon={BarChart3} title="Pas encore de données" description="Le graphique apparaîtra dès que vous créerez des événements." />
          ) : !hasChartActivity ? (
            <EmptyState icon={BarChart3} title="Aucune inscription pour le moment" description="Les statistiques apparaîtront ici après les premières inscriptions et entrées." />
          ) : (
            <div className="h-72 w-full p-4">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="colorRegistrations" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.1} />
                      <stop offset="95%" stopColor="#4F46E5" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="colorCheckins" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.1} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E9F2" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#6B7194' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6B7194' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="Inscriptions" stroke="#4F46E5" fillOpacity={1} fill="url(#colorRegistrations)" />
                  <Area type="monotone" dataKey="Entrees" stroke="#10B981" fillOpacity={1} fill="url(#colorCheckins)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel
          title="Événements à venir"
          icon={CalendarClock}
          action={(
            <Link to="/events" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
              Tous <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        >
          {loading ? (
            <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : upcomingEvents.length === 0 ? (
            <EmptyState icon={CalendarClock} title="Aucun événement à venir" description="Créez et publiez un événement pour l’ouvrir aux inscriptions." />
          ) : (
            <ul className="divide-y divide-line">
              {upcomingEvents.map((ev) => (
                <li key={ev.id}>
                  <Link to={`/events/${ev.id}`} className="flex items-center justify-between gap-2 px-5 py-3.5 transition hover:bg-canvas/60">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{ev.title}</p>
                      <p className="text-xs text-muted">{formatDateTime(ev.start_at)}</p>
                    </div>
                    <EventStatusBadge value={ev.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {canViewAudit && (
        <Panel
          title="Dernières activités (Audit)"
          icon={Activity}
          action={(
            <Link to="/audit" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
              Journal complet <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        >
          {loading ? (
            <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
          ) : logs.length === 0 ? (
            <EmptyState icon={Activity} title="Rien à signaler" description="Les opérations sensibles s’afficheront ici." />
          ) : (
            <ul className="divide-y divide-line">
              {logs.map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                  <div className="flex items-center gap-2.5">
                    <Badge tone="brand" dot={false}>{getAuditActionLabel(log.action)}</Badge>
                    <span className="font-medium text-ink">{log.actor?.name || 'Système'}</span>
                    <span className="text-muted">· {getAuditTargetLabel(log.target_type)} #{log.target_id ?? '—'}</span>
                  </div>
                  <span className="text-xs text-muted">{formatDateTime(log.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      <EventFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={(saved) => {
          if (saved?.id) navigate(`/events/${saved.id}`);
          else load();
        }}
      />
    </div>
  );
}
