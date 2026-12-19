import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, CalendarDays, Send, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { publicEventApi } from '../../services/endpoints';
import { parseApiError } from '../../utils/errors';
import { formatDateTime, formatNumber } from '../../utils/format';
import Button from '../ui/Button';

export default function EventAssistantChat({ event = null }) {
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);
  const messageEndRef = useRef(null);

  useEffect(() => {
    requestId.current += 1;
    setQuestion('');
    setMessages([]);
    setLoading(false);
  }, [event?.id]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const submitQuestion = useCallback(async (e) => {
    e.preventDefault();
    const submittedQuestion = question.trim();
    if (!submittedQuestion || loading) return;

    const currentRequestId = ++requestId.current;
    const history = messages
      .filter((message) => !message.isError)
      .slice(-8)
      .map(({ role, text }) => ({ role, text }));
    setMessages((previous) => [...previous, { role: 'user', text: submittedQuestion }]);
    setQuestion('');
    setLoading(true);

    try {
      const result = event
        ? await publicEventApi.askAssistant(event.id, submittedQuestion)
        : await publicEventApi.askCatalogAssistant(submittedQuestion, history);
      if (currentRequestId === requestId.current) {
        setMessages((previous) => [...previous, {
          role: 'assistant',
          text: result.answer,
          events: result.events || [],
        }]);
      }
    } catch (error) {
      if (currentRequestId === requestId.current) {
        const message = error.response?.data?.message || parseApiError(error).message;
        setMessages((previous) => [...previous, { role: 'assistant', text: message, isError: true }]);
      }
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [event, loading, messages, question]);

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
          <Bot className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-display text-lg font-bold">Assistant IA EventPass</h2>
          <p className="mt-1 text-sm text-muted">
            {event
              ? `Posez vos questions sur « ${event.title} ».`
              : 'Cherchez des événements et posez vos questions ici, sans choisir dans une longue liste.'}
          </p>
        </div>
      </div>

      <div aria-live="polite" className="mt-5 max-h-96 space-y-4 overflow-y-auto rounded-2xl bg-canvas/60 p-4">
        {messages.length === 0 && (
          <div className="flex items-start gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-600"><Bot className="h-4 w-4" /></span>
            <p className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-sm leading-6 text-ink shadow-sm">
              {event
                ? 'Bonjour ! Posez-moi une question sur la date, les places ou les détails de cet événement.'
                : 'Bonjour ! Dites-moi ce que vous cherchez, par exemple : « Je cherche un événement tech à Casablanca ».'}
            </p>
          </div>
        )}
        {messages.map((message, index) => (
          <div key={`${message.role}-${index}`} className={`flex items-start gap-2.5 ${message.role === 'user' ? 'justify-end' : ''}`}>
            {message.role === 'assistant' && (
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-600"><Bot className="h-4 w-4" /></span>
            )}
            <div className="max-w-[85%] space-y-2">
              <p className={`whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-6 ${message.role === 'user' ? 'rounded-tr-sm bg-brand-600 text-white' : message.isError ? 'rounded-tl-sm border border-rose-200 bg-rose-50 text-rose-700' : 'rounded-tl-sm bg-white text-ink shadow-sm'}`}>
                {message.text}
              </p>
              {message.events?.map((suggestion) => (
                <Link
                  key={suggestion.id}
                  to={`/e/${suggestion.id}`}
                  className="block rounded-xl border border-line bg-white px-3.5 py-3 transition hover:border-brand-200 hover:bg-brand-50/40"
                >
                  <span className="block text-sm font-semibold text-ink">{suggestion.title}</span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    {suggestion.starts_at && <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" />{formatDateTime(suggestion.starts_at)}</span>}
                    {suggestion.remaining_capacity != null && <span>{formatNumber(suggestion.remaining_capacity)} place(s) restante(s)</span>}
                  </span>
                  <span className="mt-2 inline-flex text-xs font-semibold text-brand-600">Voir l’événement</span>
                </Link>
              ))}
            </div>
            {message.role === 'user' && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink/5 text-muted"><UserRound className="h-4 w-4" /></span>}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2.5" role="status">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-brand-600"><Bot className="h-4 w-4" /></span>
            <p className="rounded-2xl rounded-tl-sm bg-white px-4 py-3 text-sm text-muted shadow-sm">L’assistant cherche dans les événements et prépare sa réponse…</p>
          </div>
        )}
        <span ref={messageEndRef} />
      </div>

      <form className="mt-4" onSubmit={submitQuestion}>
        <div className="flex items-end gap-2">
          <textarea
            className="field min-h-12 flex-1 resize-y"
            rows={2}
            maxLength={1000}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={event ? 'Ex. Combien de places restent disponibles ?' : 'Ex. Je cherche un événement tech à Casablanca'}
            aria-label="Votre question à l’assistant IA"
          />
          <Button type="submit" icon={Send} loading={loading} disabled={!question.trim()} className="shrink-0">Envoyer</Button>
        </div>
        <p className="mt-2 text-xs text-muted">N’incluez pas d’informations personnelles. L’assistant ne peut pas consulter vos inscriptions ou vos billets.</p>
      </form>
    </section>
  );
}
