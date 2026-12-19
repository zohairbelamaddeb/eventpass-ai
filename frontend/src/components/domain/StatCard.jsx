import { Skeleton } from '../ui/States';

export default function StatCard({ icon: Icon, label, value, hint, loading, tone = 'brand', trend }) {
  const tones = {
    brand: 'bg-indigo-600',
    accent: 'bg-coral-500',
    success: 'bg-emerald-500',
    amber: 'bg-amber-500',
  };

  return (
    <div className="card rounded-2xl p-4 shadow-sm transition hover:shadow-md sm:p-5">
      <div className="flex min-w-0 items-center gap-3.5">
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-sm ${tones[tone] || tones.brand}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-muted">{label}</p>
          {loading ? (
            <Skeleton className="mt-1.5 h-8 w-24" />
          ) : (
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <p className="font-display text-2xl font-extrabold tracking-tight text-ink">{value}</p>
              {trend && <span className="text-xs font-semibold text-emerald-600">{trend}</span>}
            </div>
          )}
          {hint && <p className="mt-0.5 truncate text-xs text-muted">{hint}</p>}
        </div>
      </div>
    </div>
  );
}
