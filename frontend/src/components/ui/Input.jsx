import { useId } from 'react';

export default function Input({ label, error, hint, icon: Icon, className = '', ...props }) {
  const id = useId();
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">{label}</label>}
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />}
        <input
          id={id}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={`field ${Icon ? 'pl-10' : ''} ${error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/10' : ''}`}
          {...props}
        />
      </div>
      {(error || hint) && (
        <p id={`${id}-msg`} className={`mt-1.5 text-[13px] ${error ? 'text-rose-600' : 'text-muted'}`}>{error || hint}</p>
      )}
    </div>
  );
}
