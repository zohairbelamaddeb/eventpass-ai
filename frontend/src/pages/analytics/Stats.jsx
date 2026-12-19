import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Bot, CheckCircle2, Percent, Sparkles, Ticket, Users, XCircle } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { eventApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatNumber } from '../../utils/format';
import StatCard from '../../components/domain/StatCard';
import Button from '../../components/ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';

function parseAiSections(text) {
  const markers = [...text.matchAll(/Résumé\s*:|Constats principaux\s*:|Actions concrètes[^:]*:/gi)];

  if (markers.length === 0) {
    return [{ title: 'Analyse', body: text, items: [] }];
  }

  return markers.map((marker, index) => {
    const start = marker.index + marker[0].length;
    const end = markers[index + 1]?.index ?? text.length;
    const body = text.slice(start, end).trim();
    const title = marker[0].toLowerCase().startsWith('résumé')
      ? 'Résumé'
      : marker[0].toLowerCase().startsWith('constats')
        ? 'Constats principaux'
        : 'Actions recommandées';
    const numberedItems = [...body.matchAll(/(?:^|\s)(\d+)\.\s+/g)];
    const items = numberedItems.map((item, itemIndex) => {
      const itemStart = item.index + item[0].length;
      const itemEnd = numberedItems[itemIndex + 1]?.index ?? body.length;

      return body.slice(itemStart, itemEnd).trim();
    });

    return { title, body: items.length > 0 ? '' : body, items };
  });
}

export default function Stats() {
  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState('');
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingStats, setLoadingStats] = useState(false);
  const [eventsError, setEventsError] = useState('');
  const [statsError, setStatsError] = useState('');
  const [aiInsights, setAiInsights] = useState('');
  const [aiError, setAiError] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const aiRequestId = useRef(0);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setEventsError('');
    try {
      const firstPage = await eventApi.list({ per_page: 100, page: 1 });
      const remainingPages = Array.from(
        { length: Math.max(0, (firstPage.meta?.last_page || 1) - 1) },
        (_, index) => index + 2,
      );
      const otherPages = await Promise.all(
        remainingPages.map((page) => eventApi.list({ per_page: 100, page })),
      );
      const list = [firstPage, ...otherPages].flatMap((page) => page.data || []);
      setEvents(list);
      if (list.length > 0) {
        setEventId((prev) => (prev && list.some((e) => String(e.id) === String(prev)) ? prev : String(list[0].id)));
      } else {
        setEventId('');
        setStats(null);
      }
    } catch (err) {
      setEventsError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  const loadStats = useCallback(async () => {
    if (!eventId) return;
    setLoadingStats(true);
    setStatsError('');
    try {
      setStats(await eventApi.stats(eventId));
    } catch (err) {
      setStats(null);
      setStatsError(parseApiError(err).message);
    } finally {
      setLoadingStats(false);
    }
  }, [eventId]);

  useEffect(() => { loadStats(); }, [loadStats]);

  useEffect(() => {
    aiRequestId.current += 1;
    setAiInsights('');
    setAiError('');
    setAiLoading(false);
  }, [eventId]);

  const generateAiInsights = useCallback(async () => {
    if (!eventId) return;
    const requestId = ++aiRequestId.current;
    setAiLoading(true);
    setAiError('');
    setAiInsights('');
    try {
      const result = await eventApi.aiInsights(eventId);
      if (requestId === aiRequestId.current) setAiInsights(result.insights);
    } catch (err) {
      if (requestId === aiRequestId.current) {
        setAiError(err.response?.data?.message || parseApiError(err).message);
      }
    } finally {
      if (requestId === aiRequestId.current) setAiLoading(false);
    }
  }, [eventId]);

  if (loading) return <div className="space-y-4"><Skeleton className="h-16 w-full" /><Skeleton className="h-64 w-full" /></div>;
  if (eventsError) return <div className="card"><ErrorState message={eventsError} onRetry={loadEvents} /></div>;
  if (events.length === 0) return (
    <div className="card">
      <EmptyState
        icon={BarChart3}
        title="Aucun événement"
        description="Créez votre premier événement pour commencer à suivre les inscriptions et les entrées."
        action={<Link to="/events"><Button>Créer un événement</Button></Link>}
      />
    </div>
  );

  const chartData = stats ? [
    { label: 'Inscriptions actives', value: stats.total_registrations, color: '#4F46E5' },
    { label: 'Confirmées', value: stats.confirmed_registrations, color: '#6366F1' },
    { label: 'Entrées OK', value: stats.total_check_ins, color: '#10B981' },
    { label: 'Scans refusés', value: stats.failed_check_ins, color: '#F59E0B' },
    { label: 'Annulées', value: stats.cancelled_registrations, color: '#EF4444' },
  ] : [];
  const hasActivity = chartData.some((item) => item.value > 0);
  const aiSections = aiInsights ? parseAiSections(aiInsights) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold sm:text-3xl">Statistiques par événement</h2>
          <p className="mt-1 text-muted">Indicateurs agrégés calculés directement par le serveur.</p>
        </div>
        <select
          className="field sm:w-72"
          value={eventId}
          onChange={(e) => setEventId(e.target.value)}
          aria-label="Sélectionner un événement"
        >
          {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
        </select>
      </div>

      {loadingStats ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : statsError ? (
        <div className="card"><ErrorState message={statsError} onRetry={loadStats} /></div>
      ) : !stats ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
            <StatCard icon={Users} label="Inscriptions actives" value={formatNumber(stats.total_registrations)} />
            <StatCard icon={CheckCircle2} label="Entrées validées" value={formatNumber(stats.total_check_ins)} tone="success" />
            <StatCard icon={Percent} label="Taux de présence" value={stats.attendance_rate} tone="accent" />
            <StatCard icon={XCircle} label="Scans refusés" value={formatNumber(stats.failed_check_ins)} />
            <StatCard icon={Ticket} label="Places restantes" value={stats.remaining_capacity != null ? formatNumber(stats.remaining_capacity) : 'Illimitée'} />
          </div>

          <section className="card p-6">
            <h3 className="font-display text-lg font-bold">{stats.event_title}</h3>
            <p className="mt-0.5 text-sm text-muted">
              Capacité : {stats.capacity != null ? formatNumber(stats.capacity) : 'Illimitée'} · Annulations : {formatNumber(stats.cancelled_registrations)}
            </p>
            {hasActivity ? (
            <div className="mt-6 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E9F2" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#6B7194' }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#6B7194' }} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[8, 8, 0, 0]}>
                    {chartData.map((entry) => <Cell key={entry.label} fill={entry.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            ) : (
              <div className="mt-4 rounded-xl bg-canvas/60">
                <EmptyState icon={BarChart3} title="Pas encore d’activité" description="Les graphiques se rempliront après les premières inscriptions et validations de billets." />
              </div>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="flex flex-col gap-4 border-b border-line bg-brand-50/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm ring-1 ring-brand-100">
                  <Sparkles className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-display text-lg font-bold">Analyse IA de l’événement</h3>
                  <p className="mt-1 max-w-2xl text-sm text-muted">
                    L’IA interprète les chiffres agrégés et suggère des actions. Aucune donnée personnelle n’est envoyée.
                  </p>
                </div>
              </div>
              <Button icon={Sparkles} loading={aiLoading} onClick={generateAiInsights}>
                {aiInsights ? 'Régénérer l’analyse' : 'Générer l’analyse'}
              </Button>
            </div>
            <div aria-live="polite" className="p-5 sm:p-6">
              {aiError ? (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{aiError}</p>
              ) : aiInsights ? (
                <div className="flex items-start gap-3 sm:gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-600 ring-1 ring-brand-200">
                    <Bot className="h-5 w-5" />
                  </span>
                  <div className="w-full max-w-4xl rounded-2xl rounded-tl-md border border-line bg-canvas/70 p-4 sm:p-5">
                    <div className="mb-4 flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-ink">EventPass AI</span>
                      <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700">Analyse terminée</span>
                    </div>
                    <div className="space-y-5">
                      {aiSections.map((section) => (
                        <section key={section.title}>
                          <h4 className="mb-2 text-sm font-bold text-ink">{section.title}</h4>
                          {section.body && <p className="whitespace-pre-line text-sm leading-6 text-muted">{section.body}</p>}
                          {section.items.length > 0 && (
                            <ol className="space-y-2.5">
                              {section.items.map((item, index) => (
                                <li key={`${section.title}-${index}`} className="flex items-start gap-2.5 text-sm leading-6 text-muted">
                                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-brand-600 ring-1 ring-brand-100">{index + 1}</span>
                                  <span>{item}</span>
                                </li>
                              ))}
                            </ol>
                          )}
                        </section>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">Lancez l’analyse pour obtenir un résumé, les constats clés et des recommandations basés sur les statistiques de cet événement.</p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
