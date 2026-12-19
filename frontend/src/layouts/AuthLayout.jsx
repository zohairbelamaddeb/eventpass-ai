import { Link, Outlet } from 'react-router-dom';
import Logo from '../components/domain/Logo';
import TicketStub from '../components/domain/TicketStub';

export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Link to="/" className="w-fit"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10"><Outlet /></div>
        <p className="text-center text-xs text-muted">© EventPass AI</p>
      </div>

      {/* Panneau visuel : expérience commune Participants, Organisateurs & Contrôle d'accès */}
      <aside className="relative hidden overflow-hidden bg-brand-600 lg:block">
        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <defs>
            <radialGradient id="beam" cx="50%" cy="0%" r="80%"><stop offset="0" stopColor="#4F46E5" stopOpacity=".65" /><stop offset="1" stopColor="#4F46E5" stopOpacity="0" /></radialGradient>
            <linearGradient id="spot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
          </defs>
          <rect width="600" height="800" fill="url(#beam)" />
          <polygon points="170,0 230,0 330,560 60,560" fill="url(#spot)" />
          <polygon points="370,0 430,0 560,560 290,560" fill="url(#spot)" />
          <path d="M0 640 Q300 600 600 640 L600 800 L0 800Z" fill="#3730A3" opacity=".72" />
          <g fill="#312E81" opacity=".8">
            {Array.from({ length: 15 }).map((_, i) => (
              <g key={i} transform={`translate(${20 + i * 40} ${690 + (i % 3) * 18})`}>
                <circle cx="0" cy="0" r="14" /><rect x="-18" y="12" width="36" height="60" rx="16" />
              </g>
            ))}
          </g>
          <circle cx="500" cy="120" r="5" fill="#FFB547" /><circle cx="60" cy="560" r="3" fill="#FFB547" opacity=".8" /><circle cx="540" cy="300" r="3" fill="#fff" opacity=".5" />
        </svg>

        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <div className="max-w-md pt-6">
            <h2 className="font-display text-4xl font-extrabold leading-[1.1] text-white xl:text-5xl">
              Découvrez, participez et contrôlez vos événements.
            </h2>
            <p className="mt-4 text-base leading-relaxed text-white/75">
              Un seul compte pour explorer les événements ouverts, obtenir vos billets QR sécurisés, organiser vos rendez-vous ou assurer l’accueil à l’entrée.
            </p>
          </div>
          <TicketStub
            className="mb-16 max-w-lg -rotate-2"
            event="Atlas Tech Summit"
            holder="Votre pass personnel"
            detail="Découverte · Inscription · Billet QR vérifié"
            value="eventpass-illustration"
          />
        </div>
      </aside>
    </div>
  );
}
