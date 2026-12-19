export default function Logo({ light = false, compact = false }) {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#4F46E5" />
        <path d="M7 12.5A2.5 2.5 0 0 0 7 17.5v2A2.5 2.5 0 0 0 9.5 22h13a2.5 2.5 0 0 0 2.5-2.5v-2a2.5 2.5 0 0 1 0-5v-2A2.5 2.5 0 0 0 22.5 8h-13A2.5 2.5 0 0 0 7 10.5z" fill="#fff" opacity=".95" />
        <circle cx="16" cy="15" r="2.6" fill="#FF6B3D" />
      </svg>
      {!compact && (
        <span className={`font-display text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
          EventPass<span className="ml-1 font-semibold text-coral-500">AI</span>
        </span>
      )}
    </div>
  );
}
