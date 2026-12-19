import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, LogOut, QrCode, ScanLine, ShieldCheck } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import CheckinResultPanel from '../../components/domain/CheckinResultPanel';
import { useToast } from '../../context/ToastContext';
import { publicScannerApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';

const SESSION_KEY = 'eventpass.scanner-sessions';
const LEGACY_SESSION_KEY = 'eventpass.scanner-session';
const SCANNER_ELEMENT_ID = 'eventpass-public-scanner';

export default function ScannerEntry() {
  const toast = useToast();
  const scannerRef = useRef(null);
  const lastScanRef = useRef('');
  const [sessions, setSessions] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]');
      if (Array.isArray(saved)) return saved;
    } catch { /* Ignore malformed saved scanner state. */ }
    const legacyToken = sessionStorage.getItem(LEGACY_SESSION_KEY);
    return legacyToken ? [{ token: legacyToken }] : [];
  });
  const event = sessions[0]?.event || null;
  const [activationCode, setActivationCode] = useState('');
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [result, setResult] = useState({ state: 'idle', name: '', message: '' });

  const saveSessions = useCallback((next) => {
    setSessions(next);
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    sessionStorage.removeItem(LEGACY_SESSION_KEY);
  }, []);

  useEffect(() => {
    let mounted = true;
    if (!sessions.length) return () => { mounted = false; };
    setLoading(true);
    Promise.all(sessions.map(async (item) => {
      try {
        const data = await publicScannerApi.session(item.token);
        return { ...item, event: data.event, gate: data.gate, expires_at: data.expires_at };
      } catch { return null; }
    })).then((checked) => {
      if (!mounted) return;
      const valid = checked.filter(Boolean);
      saveSessions(valid);
      if (valid.length < sessions.length) toast.warning('Un ou plusieurs accès scanner ont expiré ou ont été révoqués.');
    }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  // Validate all saved event sessions once when the scanner page opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activate = useCallback(async (rawCode) => {
    const cleanCode = (rawCode || '').replace(/\s+/g, '').toUpperCase();
    if (!cleanCode) return;
    setLoading(true);
    try {
      const data = await publicScannerApi.activate(cleanCode);
      const replacedSessions = sessions.filter((item) => String(item.event?.id) === String(data.event.id));
      await Promise.all(replacedSessions.map((item) => publicScannerApi.revokeSession(item.token).catch(() => null)));
      const next = sessions.filter((item) => String(item.event?.id) !== String(data.event.id));
      next.push({ token: data.session_token, event: data.event, gate: data.gate, expires_at: data.expires_at });
      saveSessions(next);
      setActivationCode('');
      setShowAddEvent(false);
      setResult({ state: 'idle', name: '', message: 'Le scanner est activé pour cet événement.' });
      toast.success('Scanner activé. Vous pouvez commencer le contrôle.');
    } catch (error) {
      toast.error(parseApiError(error).message);
    } finally {
      setLoading(false);
    }
  }, [toast, sessions, saveSessions]);

  const stopCamera = useCallback(async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // Ignore camera cleanup errors.
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => () => { stopCamera(); }, [stopCamera]);

  const submitScan = useCallback(async (rawToken) => {
    const cleanToken = (rawToken || '').trim();
    if (!cleanToken || !sessions.length) return;
    setScanning(true);
    try {
      const attempts = await Promise.all(sessions.map(async (item) => {
        if (!item.event?.id) return { item, error: { response: { status: 401 } } };
        try {
          const response = await publicScannerApi.scan(item.token, item.event.id, { token: cleanToken });
          return { item, response };
        } catch (error) {
          return { item, error };
        }
      }));

      const success = attempts.find((attempt) => attempt.response);
      if (success) {
        setResult({ state: 'granted', name: success.response.data?.participant?.name || '', message: 'Billet valide — accès autorisé.' });
        return;
      }

      const expiredTokens = attempts.filter((attempt) => [401, 403].includes(attempt.error?.response?.status)).map((attempt) => attempt.item.token);
      if (expiredTokens.length) {
        const validSessions = sessions.filter((item) => !expiredTokens.includes(item.token));
        saveSessions(validSessions);
      }

      const errors = attempts.map((attempt) => attempt.error).filter(Boolean);
      const matchedError = errors.find((error) => error.response?.status !== 404);
      const message = parseApiError(matchedError || errors[0] || {}).message.toLowerCase();
      if (message.includes('already been used')) {
        setResult({ state: 'used', name: '', message: 'Billet déjà utilisé — accès refusé.' });
      } else if (message.includes('revoked')) {
        setResult({ state: 'revoked', name: '', message: 'Billet annulé ou révoqué — accès refusé.' });
      } else {
        setResult({ state: 'invalid', name: '', message: 'Billet invalide ou ne correspondant à aucun événement activé — accès refusé.' });
      }
    } finally {
      setScanning(false);
    }
  }, [sessions, saveSessions]);

  const toggleCamera = async () => {
    if (cameraActive) {
      await stopCamera();
      return;
    }
    try {
      const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID);
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 230, height: 230 } },
        (decodedText) => {
          if (decodedText === lastScanRef.current) return;
          lastScanRef.current = decodedText;
          if (sessions.length > 0) {
            submitScan(decodedText);
          } else {
            setActivationCode(decodedText);
            activate(decodedText);
            stopCamera();
          }
        },
        () => {},
      );
      setCameraActive(true);
    } catch {
      toast.error('Impossible d’accéder à la caméra. Vérifiez son autorisation ou saisissez le code manuellement.');
      await stopCamera();
    }
  };

  const endSession = async () => {
    setLoading(true);
    await Promise.all(sessions.map((item) => publicScannerApi.revokeSession(item.token).catch(() => null)));
    await stopCamera();
    saveSessions([]);
    setLoading(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="p-2 text-white sm:p-4">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white"><ShieldCheck className="h-3.5 w-3.5 text-amber-300" /> Accès sécurisé</span>
        <div className="mt-4 flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-extrabold text-white sm:text-4xl">Scanner de billets</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-indigo-100 sm:text-base">Ajoutez les codes fournis par les organisateurs. Les billets seront vérifiés automatiquement parmi tous les événements activés.</p>
          </div>
          <span className="hidden rounded-2xl bg-white/15 p-3 text-amber-300 ring-1 ring-white/15 sm:inline-flex"><ScanLine className="h-6 w-6" /></span>
        </div>
      </section>

      {(!sessions.length || showAddEvent) ? (
        <section className="card space-y-4 p-5 sm:p-6">
          {sessions.length > 0 && <div className="flex items-center justify-between"><h2 className="font-bold text-ink">Ajouter un événement</h2><Button variant="ghost" size="sm" onClick={() => setShowAddEvent(false)}>Annuler</Button></div>}
          <form onSubmit={(e) => { e.preventDefault(); activate(activationCode); }} className="space-y-4">
            <Input
              label="Code d’activation"
              icon={QrCode}
              value={activationCode}
              onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
              placeholder="Collez le code reçu de l’organisateur"
              autoComplete="off"
              required
            />
            <Button type="submit" size="lg" loading={loading} icon={ShieldCheck} className="w-full">{sessions.length ? 'Ajouter cet événement' : 'Activer ce scanner'}</Button>
          </form>
          {sessions.length === 0 && <>
            <div className="flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />ou scannez le QR d’activation<span className="h-px flex-1 bg-line" /></div>
            <Button variant="secondary" icon={cameraActive ? CameraOff : Camera} onClick={toggleCamera} className="w-full">{cameraActive ? 'Arrêter la caméra' : 'Scanner le QR d’activation'}</Button>
            <div id={SCANNER_ELEMENT_ID} className={`overflow-hidden rounded-2xl bg-ink ${cameraActive ? 'min-h-[280px]' : 'hidden'}`} />
          </>}
        </section>
      ) : loading && !event ? (
        <div className="card p-8 text-center text-sm text-muted">Vérification de l’accès scanner…</div>
      ) : event ? (
        <div className="space-y-5">
          <section className="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">{sessions.length} événement{sessions.length > 1 ? 's' : ''} activé{sessions.length > 1 ? 's' : ''}</p>
              <div className="mt-2 flex flex-wrap gap-2">{sessions.map((item) => <span key={item.token} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">{item.event?.title || 'Événement'}</span>)}</div>
              <p className="mt-2 text-sm text-muted">Le scanner reconnaît automatiquement l’événement du billet.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={QrCode} onClick={() => setShowAddEvent(true)}>Ajouter un événement</Button>
              <Button variant="secondary" size="sm" icon={LogOut} loading={loading} onClick={endSession}>Terminer les accès</Button>
            </div>
          </section>

          <section className="card space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="flex items-center gap-2 font-display font-bold"><QrCode className="h-4 w-4 text-brand-500" /> Scanner le billet</h3>
                <p className="mt-1 text-xs text-muted">Le résultat est validé par le serveur avant d’autoriser l’entrée.</p>
              </div>
              <Button variant="secondary" size="sm" icon={cameraActive ? CameraOff : Camera} onClick={toggleCamera}>
                {cameraActive ? 'Arrêter la caméra' : 'Activer la caméra'}
              </Button>
            </div>
            <div id={SCANNER_ELEMENT_ID} className={`overflow-hidden rounded-2xl border border-dashed border-line bg-canvas ${cameraActive ? 'min-h-[280px]' : 'hidden'}`} />
            <form onSubmit={(e) => { e.preventDefault(); submitScan(e.currentTarget.elements.ticketToken.value); }} className="space-y-3">
              <Input label="Ou saisissez le code du billet" name="ticketToken" icon={ScanLine} autoComplete="off" placeholder="Code QR du billet" />
              <Button type="submit" size="lg" loading={scanning} className="w-full">Vérifier le billet</Button>
            </form>
          </section>
          <CheckinResultPanel state={result.state} name={result.name} message={result.message} />
        </div>
      ) : null}
    </div>
  );
}
