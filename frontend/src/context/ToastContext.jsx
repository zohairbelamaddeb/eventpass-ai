import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, Info, TriangleAlert, XCircle, X } from 'lucide-react';

const ToastContext = createContext(null);

const STYLES = {
  success: { icon: CheckCircle2, bar: 'bg-emerald-500', text: 'text-emerald-600' },
  error: { icon: XCircle, bar: 'bg-rose-500', text: 'text-rose-600' },
  warning: { icon: TriangleAlert, bar: 'bg-amber-500', text: 'text-amber-600' },
  info: { icon: Info, bar: 'bg-brand-500', text: 'text-brand-500' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback((type, message) => {
    const id = crypto.randomUUID();
    setToasts((t) => [...t.slice(-3), { id, type, message }]);
    setTimeout(() => dismiss(id), 5000);
  }, [dismiss]);

  const api = useMemo(() => ({
    success: (m) => push('success', m),
    error: (m) => push('error', m),
    warning: (m) => push('warning', m),
    info: (m) => push('info', m),
  }), [push]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:items-end lg:px-6">
        {toasts.map((t) => {
          const S = STYLES[t.type];
          return (
            <div key={t.id} className="pointer-events-auto flex w-full max-w-sm animate-toast-in overflow-hidden rounded-xl border border-line bg-white shadow-pop">
              <span className={`w-1 shrink-0 ${S.bar}`} />
              <S.icon className={`ml-3 mt-3.5 h-5 w-5 shrink-0 ${S.text}`} />
              <p className="flex-1 px-3 py-3.5 text-sm text-ink">{t.message}</p>
              <button onClick={() => dismiss(t.id)} aria-label="Fermer" className="px-3 text-muted hover:text-ink"><X className="h-4 w-4" /></button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast doit être utilisé dans <ToastProvider>');
  return ctx;
};
