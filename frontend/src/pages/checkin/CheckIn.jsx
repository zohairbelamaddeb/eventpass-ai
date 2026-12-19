import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, QrCode, RefreshCw, ScanLine } from 'lucide-react';
import { checkinApi, deviceApi, eventApi, gateApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatDateTime } from '../../utils/format';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Badge from '../../components/ui/Badge';
import CheckinResultPanel from '../../components/domain/CheckinResultPanel';
import { EmptyState, ErrorState, Skeleton } from '../../components/ui/States';

const SCANNER_ELEMENT_ID = 'eventpass-qr-reader';

export default function CheckIn() {
  const toast = useToast();
  const { appMode } = useAuth();
  const isCheckerMode = appMode === 'checker';
  const [searchParams, setSearchParams] = useSearchParams();

  const [events, setEvents] = useState([]);
  const [eventId, setEventId] = useState(() => searchParams.get('event') || '');
  const [gates, setGates] = useState([]);
  const [gateId, setGateId] = useState('');
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState('');

  const [loadingEvents, setLoadingEvents] = useState(true);
  const [eventsError, setEventsError] = useState('');
  const [contextError, setContextError] = useState('');

  const [tokenInput, setTokenInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const scannerRef = useRef(null);
  const lastScanRef = useRef({ token: '', ts: 0 });

  const [result, setResult] = useState({ state: 'idle', name: '', message: '' });
  const [history, setHistory] = useState([]);

  const loadEvents = useCallback(async () => {
    setLoadingEvents(true);
    setEventsError('');
    try {
      const res = await eventApi.list({ per_page: 50 });
      const list = res.data || [];
      setEvents(list);
      const preferred = searchParams.get('event');
      setEventId((prev) => {
        if (preferred && list.some((e) => String(e.id) === String(preferred))) return String(preferred);
        if (prev && list.some((e) => String(e.id) === String(prev))) return prev;
        return list.length > 0 ? String(list[0].id) : '';
      });
    } catch (err) {
      setEventsError(parseApiError(err).message);
    } finally {
      setLoadingEvents(false);
    }
  }, [searchParams]);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  const loadContextForEvent = useCallback(async () => {
    if (!eventId) return;
    setContextError('');
    try {
      const [gRes, dRes, hRes] = await Promise.all([
        gateApi.list({ event_id: eventId, per_page: 50 }),
        deviceApi.list({ status: 'active', per_page: 50 }),
        checkinApi.history(eventId, { per_page: 10 }),
      ]);
      const gList = gRes.data || [];
      setGates(gList);
      setGateId((prev) => (gList.some((g) => String(g.id) === String(prev)) ? prev : (gList[0] ? String(gList[0].id) : '')));

      const gateIds = new Set(gList.map((g) => g.id));
      const eligibleDevices = (dRes.data || []).filter((d) => !d.gate_id || gateIds.has(d.gate_id));
      setDevices(eligibleDevices);
      setDeviceId((prev) => (eligibleDevices.some((d) => String(d.id) === String(prev)) ? prev : ''));

      setHistory(hRes.data || []);
    } catch (err) {
      setContextError(parseApiError(err).message);
    }
  }, [eventId]);

  useEffect(() => { loadContextForEvent(); }, [loadContextForEvent]);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // Ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => { stopCamera(); }, [stopCamera]);

  const submitScan = useCallback(async (rawToken) => {
    const clean = (rawToken || '').trim();
    if (!clean || !eventId) return;

    setScanning(true);
    try {
      const res = await checkinApi.scan(eventId, {
        token: clean,
        gate_id: gateId ? Number(gateId) : null,
        device_id: deviceId ? Number(deviceId) : null,
      });
      setResult({
        state: 'granted',
        name: res.data?.participant?.name || 'Participant vérifié',
        message: res.message || 'Accès autorisé.',
      });
      setTokenInput('');
      loadContextForEvent();
    } catch (err) {
      const status = err.response?.status;
      const msg = parseApiError(err).message;
      if (status === 400 && msg.toLowerCase().includes('already been used')) {
        setResult({ state: 'used', name: '', message: msg });
      } else if (status === 400 && msg.toLowerCase().includes('revoked')) {
        setResult({ state: 'revoked', name: '', message: msg });
      } else {
        setResult({ state: 'invalid', name: '', message: msg });
      }
      loadContextForEvent();
    } finally {
      setScanning(false);
    }
  }, [eventId, gateId, deviceId, loadContextForEvent]);

  const toggleCamera = async () => {
    if (cameraActive) {
      await stopCamera();
      return;
    }
    try {
      const qr = new Html5Qrcode(SCANNER_ELEMENT_ID);
      scannerRef.current = qr;
      await qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const now = Date.now();
          if (decodedText === lastScanRef.current.token && now - lastScanRef.current.ts < 3000) {
            return;
          }
          lastScanRef.current = { token: decodedText, ts: now };
          submitScan(decodedText);
        },
        () => {},
      );
      setCameraActive(true);
    } catch {
      toast.error('Impossible d’accéder à la caméra. Utilisez la saisie manuelle ou un scanner USB.');
      await stopCamera();
    }
  };

  const onManualSubmit = (e) => {
    e.preventDefault();
    submitScan(tokenInput);
  };

  if (loadingEvents) return <div className="space-y-4"><Skeleton className="h-24 w-full" /><Skeleton className="h-72 w-full" /></div>;
  if (eventsError) return <div className="card"><ErrorState message={eventsError} onRetry={loadEvents} /></div>;
  if (events.length === 0) {
    return (
      <div className="card">
        <EmptyState
          icon={ScanLine}
          title={isCheckerMode ? 'Aucun événement assigné' : 'Aucun événement disponible'}
          description={isCheckerMode
            ? 'Un organisateur doit vous assigner à un événement avant que vous puissiez scanner des billets.'
            : 'Créez un événement avant de démarrer le contrôle d’accès.'}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
          {isCheckerMode ? 'Contrôle d’accès — Événements assignés' : 'Terminal Check-in'}
        </h2>
        <p className="mt-1 text-muted">
          {isCheckerMode
            ? 'Seuls les événements qui vous ont été attribués par l’organisateur sont accessibles. Chaque billet est vérifié par le serveur.'
            : 'Chaque billet scanné est validé et verrouillé côté serveur (anti double-scan).'}
        </p>
      </div>

      <div className="card grid gap-4 p-4 sm:grid-cols-3">
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Événement</label>
          <select
            className="field"
            value={eventId}
            onChange={(e) => {
              setEventId(e.target.value);
              setSearchParams({ event: e.target.value });
              setResult({ state: 'idle', name: '', message: '' });
            }}
          >
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Porte (optionnel)</label>
          <select className="field" value={gateId} onChange={(e) => setGateId(e.target.value)}>
            <option value="">Toutes les portes</option>
            {gates.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted">Scanner actif (optionnel)</label>
          <select className="field" value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
            <option value="">Aucun appareil sélectionné</option>
            {devices.map((d) => <option key={d.id} value={d.id}>{d.device_label}</option>)}
          </select>
        </div>
      </div>

      {contextError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">
          <span>Contexte portes/scanners partiellement indisponible : {contextError}</span>
          <Button variant="secondary" size="sm" onClick={loadContextForEvent}>Réessayer</Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <div className="card space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-display text-base font-bold"><QrCode className="h-4 w-4 text-brand-500" /> Scanner / Saisir un billet</h3>
              <Button variant="secondary" size="sm" icon={cameraActive ? CameraOff : Camera} onClick={toggleCamera}>
                {cameraActive ? 'Arrêter caméra' : 'Activer caméra'}
              </Button>
            </div>

            <div
              id={SCANNER_ELEMENT_ID}
              className={`overflow-hidden rounded-2xl border border-dashed border-line bg-canvas ${cameraActive ? 'min-h-[260px]' : 'hidden'}`}
            />

            <form onSubmit={onManualSubmit} className="space-y-3">
              <Input
                label="Jeton QR (saisie manuelle ou douchette USB)"
                icon={ScanLine}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Collez ou scannez le token du billet..."
                autoFocus
              />
              <Button type="submit" variant="accent" size="lg" loading={scanning} className="w-full" disabled={!tokenInput.trim()}>
                Vérifier et valider l’entrée
              </Button>
            </form>
          </div>
        </div>

        <CheckinResultPanel state={result.state} name={result.name} message={result.message} />
      </div>

      <section className="card overflow-hidden">
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h3 className="font-display text-base font-bold">Derniers passages sur cet événement</h3>
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadContextForEvent}>Actualiser</Button>
        </header>
        {history.length === 0 ? (
          <EmptyState icon={ScanLine} title="Aucun scan enregistré" description="Les scans valides et tentatives refusées s’afficheront ici." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-canvas/60 text-xs uppercase text-muted">
                <tr>
                  <th className="px-5 py-3">Participant</th>
                  <th className="px-5 py-3">Résultat</th>
                  <th className="px-5 py-3">Porte / Appareil</th>
                  <th className="px-5 py-3">Heure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {history.map((c) => (
                  <tr key={c.id}>
                    <td className="px-5 py-3 font-semibold">{c.participant?.name || `Ticket #${c.ticket_id}`}</td>
                    <td className="px-5 py-3"><Badge tone={c.result ? 'success' : 'danger'}>{c.result ? 'Autorisé' : 'Refusé'}</Badge></td>
                    <td className="px-5 py-3 text-muted">{c.gate?.name || '—'} {c.device ? `· ${c.device.device_label}` : ''}</td>
                    <td className="px-5 py-3 text-muted">{formatDateTime(c.scanned_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
