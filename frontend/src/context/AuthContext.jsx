import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { SESSION_EXPIRED_EVENT, session } from '../services/apiClient';
import { useToast } from './ToastContext';
import { translateRole } from '../utils/permissions';

const AuthContext = createContext(null);

export const filterActiveOrganizations = (orgs = []) => (
  (orgs || []).filter(
    (o) => (!o.status || o.status === 'active') && (!o.membership_status || o.membership_status === 'active'),
  )
);

export const getWorkspaceLandingRoute = (mode) => {
  if (mode === 'organizer') return '/dashboard';
  if (mode === 'checker') return '/checker';
  return '/participant';
};

const PARTICIPANT_ONLY_PREFIXES = ['/participant', '/my-registrations', '/my-tickets'];
const ORGANIZER_ONLY_PREFIXES = ['/dashboard', '/events', '/participants', '/organization', '/stats', '/audit'];
const CHECKER_ONLY_PREFIXES = ['/checker'];

export const isPathAllowedForMode = (pathname, mode) => {
  if (!pathname || ['/login', '/register'].includes(pathname)) return false;
  if (PARTICIPANT_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return mode === 'participant';
  }
  if (ORGANIZER_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return mode === 'organizer';
  }
  if (CHECKER_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return mode === 'checker';
  }
  if (pathname === '/checkin' || pathname.startsWith('/checkin/')) {
    return mode === 'organizer' || mode === 'checker';
  }
  return true;
};

export const resolvePostAuthTarget = (fromLocation, mode) => {
  const pathname = fromLocation?.pathname;
  if (isPathAllowedForMode(pathname, mode)) {
    return `${pathname}${fromLocation.search || ''}`;
  }
  return getWorkspaceLandingRoute(mode);
};

export const resolveSafeMode = (orgs, preferredOrgId, preferredMode) => {
  const activeOrgs = filterActiveOrganizations(orgs);
  const organizerOrgs = activeOrgs.filter((o) => translateRole(o.role) === 'organizer');
  const checkerOrgs = activeOrgs.filter((o) => translateRole(o.role) === 'checker');

  const canOrganize = organizerOrgs.length > 0;
  const canCheckin = checkerOrgs.length > 0;

  // Si un mode préféré est valide selon les capacités réelles retournées par le backend
  if (preferredMode === 'organizer' && canOrganize) {
    const org = organizerOrgs.find((o) => String(o.id) === String(preferredOrgId)) || organizerOrgs[0];
    return { mode: 'organizer', orgId: String(org.id) };
  }
  if (preferredMode === 'checker' && canCheckin) {
    const org = checkerOrgs.find((o) => String(o.id) === String(preferredOrgId)) || checkerOrgs[0];
    return { mode: 'checker', orgId: String(org.id) };
  }
  if (preferredMode === 'participant') {
    const anyOrg = activeOrgs.find((o) => String(o.id) === String(preferredOrgId)) || activeOrgs[0];
    return { mode: 'participant', orgId: anyOrg ? String(anyOrg.id) : null };
  }

  // Sinon, ordre par défaut : Organisateur > Agent de contrôle > Participant
  if (canOrganize) {
    const org = organizerOrgs.find((o) => String(o.id) === String(preferredOrgId)) || organizerOrgs[0];
    return { mode: 'organizer', orgId: String(org.id) };
  }
  if (canCheckin) {
    const org = checkerOrgs.find((o) => String(o.id) === String(preferredOrgId)) || checkerOrgs[0];
    return { mode: 'checker', orgId: String(org.id) };
  }

  const anyOrg = activeOrgs[0];
  return { mode: 'participant', orgId: anyOrg ? String(anyOrg.id) : null };
};

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [activeOrgId, setActiveOrgId] = useState(() => session.getOrgId());
  const [appMode, setAppModeState] = useState('participant');
  const [loading, setLoading] = useState(() => Boolean(session.getToken()));

  const applyWorkspaceResolution = useCallback((userData, rawOrgs, explicitMode = null, explicitOrgId = null) => {
    const activeOrgs = filterActiveOrganizations(rawOrgs);
    const savedMode = explicitMode
      || (userData?.account_purpose === 'organizer' ? 'organizer' : null)
      || session.getMode(userData?.id);
    const preferredOrg = explicitOrgId || session.getOrgId();
    const { mode, orgId } = resolveSafeMode(activeOrgs, preferredOrg, savedMode);

    setUser(userData);
    setOrganizations(activeOrgs);
    setAppModeState(mode);
    if (orgId) {
      session.setOrgId(orgId);
      setActiveOrgId(orgId);
    } else {
      session.clearOrgId();
      setActiveOrgId(null);
    }
    if (userData?.id) {
      session.setMode(userData.id, mode);
    }

    return { mode, orgId, organizations: activeOrgs };
  }, []);

  const refreshProfile = useCallback(async (preferredMode = null, preferredOrgId = null) => {
    const token = session.getToken();
    if (!token) {
      setUser(null);
      setOrganizations([]);
      setActiveOrgId(null);
      setAppModeState('participant');
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/user');
      const resolution = applyWorkspaceResolution(data.user, data.organizations || [], preferredMode, preferredOrgId);
      return { ...data, ...resolution };
    } catch {
      session.clear();
      setUser(null);
      setOrganizations([]);
      setActiveOrgId(null);
      setAppModeState('participant');
      return null;
    } finally {
      setLoading(false);
    }
  }, [applyWorkspaceResolution]);

  useEffect(() => {
    if (session.getToken()) {
      refreshProfile();
    }
  }, [refreshProfile]);

  useEffect(() => {
    const onExpired = () => {
      setUser(null);
      setOrganizations([]);
      setActiveOrgId(null);
      setAppModeState('participant');
      toast.warning('Votre session a expiré. Reconnectez-vous.');
      navigate('/login', { replace: true });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [navigate, toast]);

  const login = useCallback(async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    session.setToken(data.access_token);
    const preferredMode = data.user?.account_purpose === 'organizer' ? 'organizer' : null;
    const resolution = applyWorkspaceResolution(data.user, data.organizations || [], preferredMode);
    return { ...data, ...resolution };
  }, [applyWorkspaceResolution]);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    session.setToken(data.access_token);
    const orgs = data.organizations || (data.organization ? [{ ...data.organization, role: 'owner', membership_status: 'active' }] : []);
    const initialMode = orgs.length > 0 ? 'organizer' : 'participant';
    const resolution = applyWorkspaceResolution(data.user, orgs, initialMode, data.organization?.id);
    return { ...data, ...resolution };
  }, [applyWorkspaceResolution]);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network/already-revoked token errors during logout
    } finally {
      session.clear();
      setUser(null);
      setOrganizations([]);
      setActiveOrgId(null);
      setAppModeState('participant');
      navigate('/', { replace: true });
    }
  }, [navigate]);

  const selectOrganization = useCallback((orgId) => {
    const target = organizations.find((o) => String(o.id) === String(orgId));
    if (!target) return null;
    const translated = translateRole(target.role);
    const nextMode = translated === 'organizer' ? 'organizer' : translated === 'checker' ? 'checker' : 'participant';
    session.setOrgId(target.id);
    setActiveOrgId(String(target.id));
    setAppModeState(nextMode);
    if (user?.id) {
      session.setMode(user.id, nextMode);
    }
    return nextMode;
  }, [organizations, user]);

  const switchWorkspace = useCallback((targetMode) => {
    const { mode, orgId } = resolveSafeMode(organizations, activeOrgId, targetMode);
    setAppModeState(mode);
    if (orgId) {
      session.setOrgId(orgId);
      setActiveOrgId(orgId);
    }
    if (user?.id) {
      session.setMode(user.id, mode);
    }
    return mode;
  }, [organizations, activeOrgId, user]);

  const activeOrg = useMemo(
    () => organizations.find((o) => String(o.id) === String(activeOrgId)) || null,
    [organizations, activeOrgId],
  );

  const organizerOrgs = useMemo(
    () => organizations.filter((o) => translateRole(o.role) === 'organizer'),
    [organizations],
  );

  const checkerOrgs = useMemo(
    () => organizations.filter((o) => translateRole(o.role) === 'checker'),
    [organizations],
  );

  const landingRoute = useMemo(() => getWorkspaceLandingRoute(appMode), [appMode]);

  const value = useMemo(() => ({
    user,
    organizations,
    organizerOrgs,
    checkerOrgs,
    canOrganize: organizerOrgs.length > 0,
    canCheckin: checkerOrgs.length > 0,
    activeOrg,
    activeRole: activeOrg?.role || null,
    isAuthenticated: Boolean(user && session.getToken()),
    loading,
    appMode,
    landingRoute,
    setAppMode: switchWorkspace,
    switchWorkspace,
    login,
    register,
    logout,
    selectOrganization,
    refreshProfile,
    applyWorkspaceResolution,
  }), [
    user,
    organizations,
    organizerOrgs,
    checkerOrgs,
    activeOrg,
    loading,
    appMode,
    landingRoute,
    switchWorkspace,
    login,
    register,
    logout,
    selectOrganization,
    refreshProfile,
    applyWorkspaceResolution,
  ]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth doit être utilisé dans <AuthProvider>');
  return ctx;
};
