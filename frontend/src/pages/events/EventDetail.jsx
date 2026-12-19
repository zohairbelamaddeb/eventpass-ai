import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft, Ban, BarChart3, CalendarDays, Copy, DoorOpen, Edit3, ExternalLink,
  FileText, Plus, QrCode, ScanLine, Search, ShieldCheck, Smartphone, Ticket, Trash2, Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { checkinApi, checkerAssignmentApi, deviceApi, eventApi, gateApi, registrationApi, scannerAccessApi, ticketApi } from '../../services/endpoints';
import { can } from '../../utils/permissions';
import { parseApiError } from '../../utils/errors';
import { formatDateTime, formatNumber } from '../../utils/format';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Badge from '../../components/ui/Badge';
import Pagination from '../../components/ui/Pagination';
import StatCard from '../../components/domain/StatCard';
import { EventStatusBadge, RegistrationStatusBadge, TicketStatusBadge } from '../../components/domain/StatusBadge';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';
import EventFormModal from './EventFormModal';
import FormBuilder from './FormBuilder';

const TABS = [
  { id: 'overview', label: 'Aperçu', icon: CalendarDays },
  { id: 'form', label: 'Formulaire', icon: FileText },
  { id: 'registrations', label: 'Inscriptions & Tickets', icon: Ticket },
  { id: 'access', label: 'Portes & Scanners', icon: DoorOpen },
  { id: 'stats', label: 'Statistiques & Entrées', icon: BarChart3 },
];

export default function EventDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { activeRole } = useAuth();

  const canWriteEvent = can(activeRole, 'events.write');
  const canWriteForm = can(activeRole, 'forms.write');
  const canViewRegistrations = can(activeRole, 'registrations.view');
  const canViewTickets = can(activeRole, 'tickets.view');
  const canCancelReg = can(activeRole, 'registrations.cancel');
  const canRevokeTicket = can(activeRole, 'tickets.revoke');
  const canViewGates = can(activeRole, 'gates.view');
  const canWriteGates = can(activeRole, 'gates.write');
  const canScan = can(activeRole, 'checkin.scan');
  const canViewStats = can(activeRole, 'stats.view');

  const visibleTabs = TABS.filter((t) => {
    if (t.id === 'registrations') return canViewRegistrations;
    if (t.id === 'access') return canViewGates;
    if (t.id === 'stats') return canViewStats || canScan;
    return true;
  });

  const [tab, setTab] = useState('overview');
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  // Registrations & Tickets tab state
  const [regs, setRegs] = useState([]);
  const [regsMeta, setRegsMeta] = useState(null);
  const [regSearch, setRegSearch] = useState('');
  const debouncedRegSearch = useDebouncedValue(regSearch, 300);
  const [regStatus, setRegStatus] = useState('');
  const [regPage, setRegPage] = useState(1);
  const [tickets, setTickets] = useState([]);
  const [ticketsMeta, setTicketsMeta] = useState(null);
  const [ticketPage, setTicketPage] = useState(1);
  const [regsLoading, setRegsLoading] = useState(false);
  const [regsError, setRegsError] = useState('');

  // Gates, Devices & Checkers tab state
  const [gates, setGates] = useState([]);
  const [devices, setDevices] = useState([]);
  const [assignedCheckers, setAssignedCheckers] = useState([]);
  const [availableCheckers, setAvailableCheckers] = useState([]);
  const [selectedCheckerId, setSelectedCheckerId] = useState('');
  const [checkerSaving, setCheckerSaving] = useState(false);
  const [gateName, setGateName] = useState('');
  const [deviceLabel, setDeviceLabel] = useState('');
  const [deviceGateId, setDeviceGateId] = useState('');
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessError, setAccessError] = useState('');
  const [gateSaving, setGateSaving] = useState(false);
  const [deviceSaving, setDeviceSaving] = useState(false);
  const [scannerAccess, setScannerAccess] = useState({ active: false });
  const [scannerActivationCode, setScannerActivationCode] = useState('');
  const [scannerGateId, setScannerGateId] = useState('');
  const [scannerAccessSaving, setScannerAccessSaving] = useState(false);

  // Stats & Check-ins tab state
  const [stats, setStats] = useState(null);
  const [checkins, setCheckins] = useState([]);
  const [checkinsMeta, setCheckinsMeta] = useState(null);
  const [checkinPage, setCheckinPage] = useState(1);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState('');

  const loadEvent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const ev = await eventApi.show(id);
      setEvent(ev);
    } catch (err) {
      setError(parseApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { loadEvent(); }, [loadEvent]);

  const loadRegistrationsAndTickets = useCallback(async () => {
    setRegsLoading(true);
    setRegsError('');
    try {
      const regRes = await registrationApi.list(id, {
        page: regPage,
        per_page: 10,
        search: debouncedRegSearch.trim() || undefined,
        status: regStatus || undefined,
      });
      setRegs(regRes.data || []);
      setRegsMeta(regRes.meta || null);

      if (canViewTickets) {
        const tRes = await ticketApi.listByEvent(id, { page: ticketPage, per_page: 10 });
        setTickets(tRes.data || []);
        setTicketsMeta(tRes.meta || null);
      }
    } catch (err) {
      setRegsError(parseApiError(err).message);
    } finally {
      setRegsLoading(false);
    }
  }, [id, regPage, debouncedRegSearch, regStatus, canViewTickets, ticketPage]);

  const loadAccess = useCallback(async () => {
    if (!canViewGates) return;
    setAccessLoading(true);
    setAccessError('');
    try {
      const gRes = await gateApi.list({ event_id: id, per_page: 50 });
      const gateList = gRes.data || [];
      setGates(gateList);
      setDeviceGateId((prev) => (prev && gateList.some((g) => String(g.id) === String(prev)) ? prev : (gateList[0] ? String(gateList[0].id) : '')));
      const dRes = await deviceApi.list({ per_page: 50 });
      const gateIds = new Set(gateList.map((g) => g.id));
      setDevices((dRes.data || []).filter((d) => !d.gate_id || gateIds.has(d.gate_id)));

      if (canWriteGates) {
        const [cRes, scannerRes] = await Promise.all([checkerAssignmentApi.list(id), scannerAccessApi.show(id)]);
        const assigned = cRes.data || [];
        const available = cRes.available_checkers || [];
        setAssignedCheckers(assigned);
        setAvailableCheckers(available);
        const assignedIds = new Set(assigned.map((u) => u.id));
        const unassigned = available.filter((u) => !assignedIds.has(u.id));
        setSelectedCheckerId(unassigned[0] ? String(unassigned[0].id) : '');
        setScannerAccess(scannerRes || { active: false });
        setScannerGateId((prev) => (prev && gateList.some((gate) => String(gate.id) === String(prev)) ? prev : ''));
      }
    } catch (err) {
      setAccessError(parseApiError(err).message);
    } finally {
      setAccessLoading(false);
    }
  }, [id, canViewGates, canWriteGates]);

  const loadStatsAndHistory = useCallback(async () => {
    setStatsLoading(true);
    setStatsError('');
    try {
      if (canViewStats) {
        setStats(await eventApi.stats(id));
      }
      if (canScan) {
        const cRes = await checkinApi.history(id, { page: checkinPage, per_page: 10 });
        setCheckins(cRes.data || []);
        setCheckinsMeta(cRes.meta || null);
      }
    } catch (err) {
      setStatsError(parseApiError(err).message);
    } finally {
      setStatsLoading(false);
    }
  }, [id, canViewStats, canScan, checkinPage]);

  useEffect(() => {
    if (!event) return;
    if (tab === 'registrations') loadRegistrationsAndTickets();
    if (tab === 'access') loadAccess();
    if (tab === 'stats') loadStatsAndHistory();
  }, [tab, event, loadRegistrationsAndTickets, loadAccess, loadStatsAndHistory]);

  const onDeleteEvent = async () => {
    if (!window.confirm(`Supprimer définitivement « ${event.title} » ?`)) return;
    try {
      await eventApi.remove(event.id);
      toast.success('Événement supprimé.');
      navigate('/events', { replace: true });
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onQuickPublish = async () => {
    try {
      const updated = await eventApi.update(event.id, { status: 'published', visibility: true });
      setEvent((prev) => ({
        ...prev,
        ...updated,
        registrations_count: updated.registrations_count ?? prev?.registrations_count,
        check_ins_count: updated.check_ins_count ?? prev?.check_ins_count,
      }));
      toast.success('Événement publié et ouvert aux inscriptions.');
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onCancelReg = async (regId) => {
    if (!window.confirm('Annuler cette inscription et révoquer son billet ?')) return;
    try {
      await registrationApi.cancel(regId);
      toast.success('Inscription annulée.');
      loadRegistrationsAndTickets();
      loadEvent();
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onRevokeTicket = async (ticketId) => {
    if (!window.confirm('Révoquer ce billet ? Il ne pourra plus être scanné.')) return;
    try {
      await ticketApi.revoke(ticketId);
      toast.success('Billet révoqué.');
      loadRegistrationsAndTickets();
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onCreateGate = async (e) => {
    e.preventDefault();
    if (!gateName.trim()) return;
    setGateSaving(true);
    try {
      await gateApi.create({ event_id: Number(id), name: gateName.trim() });
      setGateName('');
      toast.success('Porte ajoutée.');
      loadAccess();
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setGateSaving(false);
    }
  };

  const onDeleteGate = async (gateId) => {
    if (!window.confirm('Supprimer cette porte ?')) return;
    try {
      await gateApi.remove(gateId);
      toast.success('Porte supprimée.');
      loadAccess();
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onCreateDevice = async (e) => {
    e.preventDefault();
    if (!deviceLabel.trim()) return;
    setDeviceSaving(true);
    try {
      await deviceApi.create({
        device_label: deviceLabel.trim(),
        gate_id: deviceGateId ? Number(deviceGateId) : null,
      });
      setDeviceLabel('');
      toast.success('Appareil de scan enregistré.');
      loadAccess();
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setDeviceSaving(false);
    }
  };

  const onToggleDevice = async (dev) => {
    try {
      await deviceApi.update(dev.id, { status: dev.status === 'active' ? 'disabled' : 'active' });
      toast.success('Statut de l’appareil mis à jour.');
      loadAccess();
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onDeleteDevice = async (devId) => {
    if (!window.confirm('Supprimer cet appareil de scan ?')) return;
    try {
      await deviceApi.remove(devId);
      toast.success('Appareil supprimé.');
      loadAccess();
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onAssignChecker = async (e) => {
    e.preventDefault();
    if (!selectedCheckerId) return;
    setCheckerSaving(true);
    try {
      await checkerAssignmentApi.assign(id, selectedCheckerId);
      toast.success('Agent de contrôle assigné à cet événement.');
      loadAccess();
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setCheckerSaving(false);
    }
  };

  const onUnassignChecker = async (userId) => {
    if (!window.confirm('Retirer l’accès de cet agent pour cet événement ?')) return;
    try {
      await checkerAssignmentApi.remove(id, userId);
      toast.success('Affectation retirée.');
      loadAccess();
    } catch (err) {
      toast.error(parseApiError(err).message);
    }
  };

  const onGenerateScannerAccess = async () => {
    if (scannerAccess.active && !scannerActivationCode && !window.confirm('Générer un nouveau code désactivera immédiatement le code partagé actuellement. Continuer ?')) return;
    setScannerAccessSaving(true);
    try {
      const created = await scannerAccessApi.create(id, { gate_id: scannerGateId ? Number(scannerGateId) : null });
      setScannerAccess({ active: true, expires_at: created.expires_at, gate_id: scannerGateId || null });
      setScannerActivationCode(created.activation_code);
      toast.success('Code d’activation généré. Partagez-le uniquement avec l’équipe de contrôle.');
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setScannerAccessSaving(false);
    }
  };

  const onRevokeScannerAccess = async () => {
    if (!window.confirm('Révoquer le code désactivera toutes les sessions scanner associées. Continuer ?')) return;
    setScannerAccessSaving(true);
    try {
      await scannerAccessApi.revoke(id);
      setScannerAccess({ active: false });
      setScannerActivationCode('');
      toast.success('Accès scanner révoqué.');
    } catch (err) {
      toast.error(parseApiError(err).message);
    } finally {
      setScannerAccessSaving(false);
    }
  };

  const onCopyScannerCode = async () => {
    try {
      await navigator.clipboard.writeText(scannerActivationCode);
      toast.success('Code copié.');
    } catch {
      toast.info(`Code d’activation : ${scannerActivationCode}`);
    }
  };

  const copyPublicLink = async () => {
    const url = `${window.location.origin}/e/${id}`;
    try {
      await navigator.clipboard?.writeText(url);
      toast.success('Lien public copié.');
    } catch {
      toast.info(`Lien public : ${url}`);
    }
  };

  if (loading) return <div className="space-y-4"><Skeleton className="h-12 w-64" /><Skeleton className="h-64 w-full" /></div>;
  if (error) return <div className="card"><ErrorState message={error} onRetry={loadEvent} /></div>;
  if (!event) return null;

  const isPubliclyOpen = event.status === 'published' && event.visibility;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link to="/events" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Retour aux événements
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-2xl font-extrabold sm:text-3xl">{event.title}</h2>
            <EventStatusBadge value={event.status} />
            <Badge tone={event.visibility ? 'brand' : 'neutral'} dot={false}>{event.visibility ? 'Visible' : 'Masqué'}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">{formatDateTime(event.start_at)} → {formatDateTime(event.end_at)}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canWriteEvent && !isPubliclyOpen && event.status === 'draft' && (
            <Button variant="accent" size="sm" onClick={onQuickPublish}>Publier maintenant</Button>
          )}
          <Button variant="secondary" size="sm" icon={Copy} onClick={copyPublicLink}>Copier lien public</Button>
          {isPubliclyOpen && (
            <Link to={`/e/${event.id}`} target="_blank" rel="noreferrer">
              <Button variant="secondary" size="sm" icon={ExternalLink}>Ouvrir</Button>
            </Link>
          )}
          {canScan && (
            <Link to={`/checkin?event=${event.id}`}>
              <Button size="sm" icon={ScanLine}>Terminal Check-in</Button>
            </Link>
          )}
        </div>
      </div>

      {/* Onglets */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-line pb-1">
        {visibleTabs.map(({ id: tabId, label, icon: Icon }) => (
          <button
            key={tabId}
            type="button"
            onClick={() => setTab(tabId)}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === tabId ? 'bg-brand-50 text-brand-600' : 'text-muted hover:bg-white hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          {event.cover_image_url && (
            <img src={event.cover_image_url} alt={event.title} className="aspect-[16/6] w-full rounded-2xl object-cover" />
          )}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={Users} label="Inscriptions" value={formatNumber(event.registrations_count ?? 0)} />
            <StatCard icon={Ticket} label="Capacité" value={event.capacity != null ? formatNumber(event.capacity) : 'Illimitée'} tone="accent" />
            <StatCard icon={ScanLine} label="Entrées enregistrées" value={formatNumber(event.check_ins_count ?? 0)} tone="success" />
            <StatCard icon={QrCode} label="Slug public" value={<span className="font-mono text-base">{event.slug}</span>} />
          </div>

          <div className="card space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold">Informations générales</h3>
              {canWriteEvent && (
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" icon={Edit3} onClick={() => setEditOpen(true)}>Modifier</Button>
                  <Button variant="danger" size="sm" icon={Trash2} onClick={onDeleteEvent}>Supprimer</Button>
                </div>
              )}
            </div>
            <p className="whitespace-pre-line text-sm leading-relaxed text-ink/85">
              {event.description || 'Aucune description renseignée.'}
            </p>
          </div>
        </div>
      )}

      {tab === 'form' && <FormBuilder eventId={event.id} canEdit={canWriteForm} />}

      {tab === 'registrations' && (
        <div className="space-y-6">
          <div className="card p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                icon={Search}
                placeholder="Rechercher un inscrit (nom ou e-mail)..."
                value={regSearch}
                onChange={(e) => { setRegSearch(e.target.value); setRegPage(1); }}
              />
              <select className="field" value={regStatus} onChange={(e) => { setRegStatus(e.target.value); setRegPage(1); }}>
                <option value="">Tous les statuts</option>
                <option value="confirmed">Confirmée</option>
                <option value="attended">Présent</option>
                <option value="cancelled">Annulée</option>
              </select>
            </div>
          </div>

          <section className="card overflow-hidden">
            <header className="border-b border-line px-5 py-3.5 font-display text-base font-bold">Inscriptions</header>
            {regsLoading ? (
              <div className="space-y-3 p-5">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
            ) : regsError ? (
              <ErrorState message={regsError} onRetry={loadRegistrationsAndTickets} />
            ) : regs.length === 0 ? (
              <EmptyState icon={Users} title="Aucune inscription" description="Aucune inscription ne correspond à vos critères." />
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                      <tr>
                        <th className="px-5 py-3">Participant</th>
                        <th className="px-5 py-3">Statut inscription</th>
                        <th className="px-5 py-3">Billet</th>
                        <th className="px-5 py-3">Date</th>
                        {canCancelReg && <th className="px-5 py-3 text-right">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {regs.map((r) => (
                        <tr key={r.id}>
                          <td className="px-5 py-3">
                            <p className="font-semibold">{r.participant?.name}</p>
                            <p className="text-xs text-muted">{r.participant?.email}</p>
                          </td>
                          <td className="px-5 py-3"><RegistrationStatusBadge value={r.status} /></td>
                          <td className="px-5 py-3">{r.ticket ? <TicketStatusBadge value={r.ticket.status} /> : '—'}</td>
                          <td className="px-5 py-3 text-muted">{formatDateTime(r.created_at)}</td>
                          {canCancelReg && (
                            <td className="px-5 py-3 text-right">
                              {r.status !== 'cancelled' && (
                                <Button variant="ghost" size="sm" className="text-rose-600" onClick={() => onCancelReg(r.id)}>
                                  Annuler
                                </Button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination meta={regsMeta} onPageChange={setRegPage} />
              </>
            )}
          </section>

          {canViewTickets && (
            <section className="card overflow-hidden">
              <header className="border-b border-line px-5 py-3.5 font-display text-base font-bold">Billets émis</header>
              {tickets.length === 0 ? (
                <EmptyState icon={Ticket} title="Aucun billet" />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                        <tr>
                          <th className="px-5 py-3">Ticket #</th>
                          <th className="px-5 py-3">Titulaire</th>
                          <th className="px-5 py-3">Statut</th>
                          <th className="px-5 py-3">Émis le</th>
                          {canRevokeTicket && <th className="px-5 py-3 text-right">Action</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {tickets.map((t) => (
                          <tr key={t.id}>
                            <td className="px-5 py-3 font-mono text-xs">#{t.id}</td>
                            <td className="px-5 py-3">
                              <p className="font-semibold">{t.participant?.name || '—'}</p>
                              <p className="text-xs text-muted">{t.participant?.email}</p>
                            </td>
                            <td className="px-5 py-3"><TicketStatusBadge value={t.status} /></td>
                            <td className="px-5 py-3 text-muted">{formatDateTime(t.issued_at)}</td>
                            {canRevokeTicket && (
                              <td className="px-5 py-3 text-right">
                                {t.status === 'valid' && (
                                  <Button variant="ghost" size="sm" icon={Ban} className="text-rose-600" onClick={() => onRevokeTicket(t.id)}>
                                    Révoquer
                                  </Button>
                                )}
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination meta={ticketsMeta} onPageChange={setTicketPage} />
                </>
              )}
            </section>
          )}
        </div>
      )}

      {tab === 'access' && (
        accessLoading ? (
          <div className="grid gap-6 lg:grid-cols-2"><Skeleton className="h-56 w-full rounded-2xl" /><Skeleton className="h-56 w-full rounded-2xl" /></div>
        ) : accessError ? (
          <div className="card"><ErrorState message={accessError} onRetry={loadAccess} /></div>
        ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {canWriteGates && (
            <section className="card space-y-4 border-brand-100 p-5 lg:col-span-2">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-bold"><ScanLine className="h-4 w-4 text-brand-500" /> Activer un scanner simple</h3>
                  <p className="mt-1 max-w-3xl text-sm text-muted">Partagez un code temporaire avec l’équipe. Aucun compte n’est nécessaire ; chaque téléphone sera autorisé uniquement pour cet événement. Un nouveau code révoque automatiquement l’ancien et toutes ses sessions.</p>
                </div>
                <Link to="/scanner" className="shrink-0 text-sm font-semibold text-brand-600 hover:underline">Ouvrir la page Scanner</Link>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Porte associée (optionnel)</label>
                  <select className="field" value={scannerGateId} onChange={(e) => setScannerGateId(e.target.value)}>
                    <option value="">Toutes les portes</option>
                    {gates.map((gate) => <option key={gate.id} value={gate.id}>{gate.name}</option>)}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button icon={QrCode} loading={scannerAccessSaving} onClick={onGenerateScannerAccess}>
                    {scannerAccess.active ? 'Générer un nouveau code' : 'Activer le scanner'}
                  </Button>
                  {scannerAccess.active && <Button variant="danger" loading={scannerAccessSaving} onClick={onRevokeScannerAccess}>Révoquer l’accès</Button>}
                </div>
              </div>
              {scannerAccess.active && (
                <div className="flex flex-col gap-4 rounded-2xl border border-brand-100 bg-brand-50/50 p-4 sm:flex-row sm:items-center">
                  {scannerActivationCode ? (
                    <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-xl bg-white p-2"><QRCodeSVG value={scannerActivationCode} size={128} /></div>
                  ) : <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl bg-white text-brand-600"><ShieldCheck className="h-10 w-10" /></div>}
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">{scannerActivationCode ? 'Code prêt à partager' : 'Un code est actif'}</p>
                    {scannerActivationCode ? (
                      <>
                        <p className="mt-1 break-all rounded-lg bg-white px-3 py-2 font-mono text-sm tracking-wider text-brand-700">{scannerActivationCode}</p>
                        <Button variant="secondary" size="sm" icon={Copy} className="mt-2" onClick={onCopyScannerCode}>Copier le code</Button>
                      </>
                    ) : <p className="mt-1 text-sm text-muted">Le code secret n’est affiché qu’au moment de sa création. Générez un nouveau code pour le partager.</p>}
                    <p className="mt-2 text-xs text-muted">Expire le {formatDateTime(scannerAccess.expires_at)}{scannerAccess.gate_id ? ` · Porte : ${gates.find((gate) => String(gate.id) === String(scannerAccess.gate_id))?.name || 'assignée'}` : ''}</p>
                  </div>
                </div>
              )}
            </section>
          )}
          <section className="card space-y-4 p-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold"><DoorOpen className="h-4 w-4 text-brand-500" /> Portes d’accès</h3>
            {canWriteGates && (
              <form onSubmit={onCreateGate} className="flex gap-2">
                <Input placeholder="Nom de la porte (ex : Entrée Nord)" value={gateName} onChange={(e) => setGateName(e.target.value)} className="flex-1" required />
                <Button type="submit" size="md" icon={Plus} loading={gateSaving}>Ajouter</Button>
              </form>
            )}
            {gates.length === 0 ? (
              <p className="text-sm text-muted">Aucune porte configurée pour cet événement.</p>
            ) : (
              <ul className="divide-y divide-line">
                {gates.map((g) => (
                  <li key={g.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-semibold">{g.name}</p>
                      <p className="text-xs text-muted">ID #{g.id} · {g.devices_count ?? 0} scanner(s)</p>
                    </div>
                    {canWriteGates && (
                      <Button variant="ghost" size="sm" icon={Trash2} className="text-rose-600" onClick={() => onDeleteGate(g.id)} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card space-y-4 p-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold"><Smartphone className="h-4 w-4 text-brand-500" /> Appareils de scan</h3>
            {canWriteGates && (
              <form onSubmit={onCreateDevice} className="space-y-2.5">
                <div className="flex gap-2">
                  <Input placeholder="Libellé appareil (ex : Mobile #2)" value={deviceLabel} onChange={(e) => setDeviceLabel(e.target.value)} className="flex-1" required />
                  <Button type="submit" size="md" icon={Plus} loading={deviceSaving}>Ajouter</Button>
                </div>
                <select className="field" value={deviceGateId} onChange={(e) => setDeviceGateId(e.target.value)}>
                  <option value="">Aucune porte assignée</option>
                  {gates.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </form>
            )}
            {devices.length === 0 ? (
              <p className="text-sm text-muted">Aucun scanner enregistré.</p>
            ) : (
              <ul className="divide-y divide-line">
                {devices.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div>
                      <p className="font-semibold">{d.device_label}</p>
                      <p className="text-xs text-muted">{d.gate?.name || 'Sans porte'} · Dernier scan : {formatDateTime(d.last_seen_at)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={d.status === 'active' ? 'success' : 'danger'}>{d.status === 'active' ? 'Actif' : 'Désactivé'}</Badge>
                      {canWriteGates && (
                        <>
                          <Button variant="secondary" size="sm" onClick={() => onToggleDevice(d)}>
                            {d.status === 'active' ? 'Désactiver' : 'Activer'}
                          </Button>
                          <Button variant="ghost" size="sm" icon={Trash2} className="text-rose-600" onClick={() => onDeleteDevice(d.id)} />
                        </>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {canWriteGates && (
            <section className="card space-y-4 p-5 lg:col-span-2">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-bold">
                  <ShieldCheck className="h-4 w-4 text-brand-500" /> Agents de contrôle assignés à cet événement
                </h3>
                <p className="mt-0.5 text-xs text-muted">
                  Seuls les agents de contrôle (« checkin_staff ») explicitement assignés ci-dessous peuvent voir et scanner les billets de cet événement.
                </p>
              </div>

              {(() => {
                const assignedIds = new Set(assignedCheckers.map((c) => c.id));
                const unassignedCheckers = availableCheckers.filter((c) => !assignedIds.has(c.id));

                return availableCheckers.length === 0 ? (
                  <p className="text-sm text-muted">
                    Aucun membre avec le rôle Agent de contrôle dans cette organisation. Ajoutez-en un dans{' '}
                    <Link to="/organization/members" className="font-semibold text-brand-600 hover:underline">Équipe & Rôles</Link>.
                  </p>
                ) : unassignedCheckers.length > 0 ? (
                  <form onSubmit={onAssignChecker} className="flex flex-wrap gap-2">
                    <select
                      className="field flex-1 min-w-[220px]"
                      value={selectedCheckerId}
                      onChange={(e) => setSelectedCheckerId(e.target.value)}
                      aria-label="Choisir un agent de contrôle"
                    >
                      {unassignedCheckers.map((c) => (
                        <option key={c.id} value={c.id}>{c.name} ({c.email})</option>
                      ))}
                    </select>
                    <Button type="submit" size="md" icon={Plus} loading={checkerSaving}>Assigner à l’événement</Button>
                  </form>
                ) : (
                  <p className="text-xs text-muted">Tous les agents de contrôle de l’organisation sont déjà assignés à cet événement.</p>
                );
              })()}

              {assignedCheckers.length === 0 ? (
                <p className="text-sm text-muted">Aucun agent de contrôle assigné pour le moment.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {assignedCheckers.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                      <div>
                        <p className="font-semibold text-ink">{c.name}</p>
                        <p className="text-xs text-muted">{c.email}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={Trash2}
                        className="text-rose-600"
                        onClick={() => onUnassignChecker(c.id)}
                      >
                        Retirer
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
        )
      )}

      {tab === 'stats' && (
        statsLoading ? (
          <div className="space-y-4"><Skeleton className="h-28 w-full rounded-2xl" /><Skeleton className="h-56 w-full rounded-2xl" /></div>
        ) : statsError ? (
          <div className="card"><ErrorState message={statsError} onRetry={loadStatsAndHistory} /></div>
        ) : (
        <div className="space-y-6">
          {stats && (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={Users} label="Inscriptions actives" value={formatNumber(stats.total_registrations)} />
              <StatCard icon={ScanLine} label="Entrées valides" value={formatNumber(stats.total_check_ins)} tone="success" />
              <StatCard icon={BarChart3} label="Taux de présence" value={stats.attendance_rate} tone="accent" />
              <StatCard icon={Ticket} label="Places restantes" value={stats.remaining_capacity != null ? formatNumber(stats.remaining_capacity) : 'Illimitée'} />
            </div>
          )}

          {canScan && (
            <section className="card overflow-hidden">
              <header className="border-b border-line px-5 py-3.5 font-display text-base font-bold">Historique des scans</header>
              {checkins.length === 0 ? (
                <EmptyState icon={ScanLine} title="Aucun scan enregistré" />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                        <tr>
                          <th className="px-5 py-3">Participant</th>
                          <th className="px-5 py-3">Résultat</th>
                          <th className="px-5 py-3">Porte / Appareil</th>
                          <th className="px-5 py-3">Agent</th>
                          <th className="px-5 py-3">Heure</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {checkins.map((c) => (
                          <tr key={c.id}>
                            <td className="px-5 py-3 font-semibold">{c.participant?.name || `Ticket #${c.ticket_id}`}</td>
                            <td className="px-5 py-3">
                              <Badge tone={c.result ? 'success' : 'danger'}>{c.result ? 'Autorisé' : 'Refusé'}</Badge>
                            </td>
                            <td className="px-5 py-3 text-muted">{c.gate?.name || '—'} {c.device ? `· ${c.device.device_label}` : ''}</td>
                            <td className="px-5 py-3 text-muted">{c.agent?.name || '—'}</td>
                            <td className="px-5 py-3 text-muted">{formatDateTime(c.scanned_at)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Pagination meta={checkinsMeta} onPageChange={setCheckinPage} />
                </>
              )}
            </section>
          )}
        </div>
        )
      )}

      <EventFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        event={event}
        onSaved={(updated) => setEvent((prev) => ({
          ...prev,
          ...updated,
          registrations_count: updated.registrations_count ?? prev?.registrations_count,
          check_ins_count: updated.check_ins_count ?? prev?.check_ins_count,
        }))}
      />
    </div>
  );
}
