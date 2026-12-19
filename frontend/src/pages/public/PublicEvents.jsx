import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Search, Ticket, ArrowRight, Clock, Filter, Sparkles } from 'lucide-react';
import { publicEventApi } from '../../services/endpoints';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { parseApiError } from '../../utils/errors';
import { formatDateTime, formatNumber } from '../../utils/format';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Pagination from '../../components/ui/Pagination';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';

// الصور الافتراضية بناءً على رقم المعرف لضمان التنوع البصري
const FALLBACK_IMAGES = [
  'https://images.unsplash.com/photo-1540575861501-7ad0582373f3?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1475721027187-4024733923f6?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1511795409834-ef04bbd61622?auto=format&fit=crop&w=800&q=80',
  'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=800&q=80',
];

const getEventImage = (id) => FALLBACK_IMAGES[id % FALLBACK_IMAGES.length];

export default function PublicEvents() {
  const [events, setEvents] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [availabilityFilter, setAvailabilityFilter] = useState('all');
  const [sortBy, setSortBy] = useState('soonest');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await publicEventApi.list({
        page,
        per_page: 12,
        search: debouncedSearch.trim() || undefined,
      });
      setEvents(res.data || []);
      setMeta(res.meta || null);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch]);

  useEffect(() => { load(); }, [load]);

  const filteredEvents = useMemo(() => {
    let list = [...events];
    if (availabilityFilter === 'available') {
      list = list.filter((ev) => ev.remaining_capacity == null || ev.remaining_capacity > 0);
    } else if (availabilityFilter === 'limited') {
      list = list.filter((ev) => ev.capacity != null);
    }
    if (sortBy === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title, 'fr'));
    } else {
      list.sort((a, b) => new Date(a.start_at) - new Date(b.start_at));
    }
    return list;
  }, [events, availabilityFilter, sortBy]);

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Section */}
      <div className="relative px-6 py-16 text-center text-white sm:px-12 sm:py-24">
        <div className="relative z-10 mx-auto max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-sm font-semibold backdrop-blur-md">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Découvrez les meilleurs événements au Maroc</span>
          </div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-6xl">
            Vivez des moments <span className="text-amber-400">inoubliables</span>
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-indigo-100 sm:text-xl">
            Réservez vos places pour les conférences, ateliers et festivals les plus attendus. Votre pass d'accès sécurisé en un clic.
          </p>
          <div className="flex flex-col justify-center gap-4 pt-4 sm:flex-row">
            <Button variant="accent" size="lg" className="h-14 px-8 text-lg" onClick={() => document.getElementById('discovery-filters')?.scrollIntoView({ behavior: 'smooth' })}>
              Explorer le catalogue
            </Button>
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div id="discovery-filters" className="scroll-mt-24 space-y-6">
        <div className="flex flex-col items-center justify-between gap-6 md:flex-row">
          <div className="flex-1 space-y-1">
            <h2 className="font-display text-2xl font-extrabold text-white">Événements à la une</h2>
            <p className="text-indigo-100/75">Trouvez l'inspiration pour votre prochaine sortie.</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-3 md:w-auto">
            <div className="relative flex-1 md:w-72 md:flex-none">
              <Input
                icon={Search}
                placeholder="Nom, mot-clé..."
                className="h-12 w-full rounded-2xl"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="flex h-12 items-center gap-2 rounded-2xl border border-line bg-white px-3 shadow-sm">
                <Filter className="h-4 w-4 text-muted" />
                <select
                  className="bg-transparent text-sm font-medium text-ink focus:outline-none"
                  value={availabilityFilter}
                  onChange={(e) => setAvailabilityFilter(e.target.value)}
                  aria-label="Filtrer par disponibilité"
                >
                  <option value="all">Tout</option>
                  <option value="available">Disponible</option>
                  <option value="limited">Capacité limitée</option>
                </select>
              </div>
              <div className="flex h-12 items-center gap-2 rounded-2xl border border-line bg-white px-3 shadow-sm">
                <Clock className="h-4 w-4 text-muted" />
                <select
                  className="bg-transparent text-sm font-medium text-ink focus:outline-none"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Trier les événements"
                >
                  <option value="soonest">Bientôt</option>
                  <option value="title">Nom A-Z</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="space-y-4">
                <Skeleton className="!bg-white/10 aspect-[16/9] w-full rounded-[1.5rem]" />
                <Skeleton className="!bg-white/10 h-6 w-3/4 rounded-lg" />
                <Skeleton className="!bg-white/10 h-4 w-1/2 rounded-lg" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="card rounded-[1.5rem]"><ErrorState message={error} onRetry={load} /></div>
        ) : filteredEvents.length === 0 ? (
          <div className="card rounded-[1.5rem] py-16 text-center">
            <EmptyState
              icon={CalendarDays}
              title="Aucun événement trouvé"
              description="Essayez de modifier vos filtres ou votre recherche."
            />
          </div>
        ) : (
          <>
            <div className="grid gap-8 sm:grid-cols-2">
              {filteredEvents.map((ev) => (
                <article key={ev.id} className="group flex flex-col overflow-hidden rounded-[2rem] border border-line bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
                  <Link to={`/e/${ev.id}`} className="relative block aspect-[16/9] overflow-hidden">
                    <img
                      src={ev.cover_image_url || getEventImage(ev.id)}
                      alt={ev.title}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getEventImage(ev.id);
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/60 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                    <div className="absolute top-4 left-4">
                      <Badge tone={ev.remaining_capacity === 0 ? 'warning' : 'success'} className="backdrop-blur-md shadow-lg">
                        {ev.remaining_capacity === 0 ? 'Complet' : 'Ouvert'}
                      </Badge>
                    </div>
                  </Link>

                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {new Date(ev.start_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}
                      </div>
                      <h3 className="font-display text-xl font-extrabold text-ink transition-colors group-hover:text-indigo-600">
                        {ev.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
                        <div className="flex items-center gap-1.5">
                          <Clock className="h-4 w-4" />
                          {new Date(ev.start_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      {ev.description && <p className="line-clamp-2 text-sm leading-relaxed text-muted">{ev.description}</p>}
                    </div>

                    <div className="mt-6 flex items-center justify-between gap-4 border-t border-line pt-5">
                      {ev.remaining_capacity != null && (
                        <div className="flex flex-col">
                          <span className="text-[11px] font-bold uppercase tracking-tight text-muted/60">Disponibilité</span>
                          <span className="text-sm font-extrabold text-ink">
                            {formatNumber(ev.remaining_capacity)} <span className="text-xs font-medium text-muted">places</span>
                          </span>
                        </div>
                      )}
                      <Link to={`/e/${ev.id}`} className="flex-shrink-0">
                        <Button variant="accent" className="h-10 gap-2 rounded-xl px-5 font-bold shadow-lg shadow-coral-500/20 transition-all hover:shadow-coral-500/40">
                          Réserver <ArrowRight className="h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <div className="mt-12 flex justify-center">
              <div className="card inline-flex overflow-hidden rounded-2xl shadow-sm">
                <Pagination meta={meta} onPageChange={setPage} />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Footer / CTA Section */}
      <div className="px-8 py-16 text-center text-white sm:px-12">
        <div className="mx-auto max-w-2xl space-y-6">
          <h2 className="font-display text-3xl font-extrabold sm:text-4xl">Prêt à organiser votre événement ?</h2>
          <p className="text-white/60">
            Rejoignez des centaines d'organisateurs et profitez de nos outils de gestion sécurisés.
          </p>
          <div className="pt-4">
            <Link to="/register">
              <Button variant="accent" size="lg" className="h-14 px-10 text-lg shadow-lg shadow-coral-500/20">
                Créer mon organisation gratuitement
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
