import { QRCodeSVG } from 'qrcode.react';

// Le « pass d'accès » : élément signature de l'interface (billet à encoches + QR).
// `value` = token brut à encoder (jamais un hash : le check-in attend le token brut).
export default function TicketStub({ event, holder, detail, value, className = '' }) {
  return (
    <div className={`drop-shadow-[0_24px_40px_rgba(5,8,30,.45)] ${className}`}>
      <div className="pass flex" style={{ '--x': '68%' }}>
        <div className="flex-1 p-6 pr-5">
          <p className="text-[13px] font-medium text-coral-600">Pass d’accès</p>
          <h3 className="mt-1.5 font-display text-xl font-extrabold leading-tight text-ink">{event}</h3>
          <p className="mt-5 text-xs text-muted">Titulaire</p>
          <p className="text-[15px] font-semibold">{holder}</p>
          {detail && <p className="mt-3 text-[13px] text-muted">{detail}</p>}
        </div>
        <div className="pass-perf flex w-[32%] items-center justify-center p-4">
          <QRCodeSVG value={value} size={104} level="M" fgColor="#0F1535" bgColor="transparent" className="h-auto w-full max-w-[110px]" />
        </div>
      </div>
    </div>
  );
}
