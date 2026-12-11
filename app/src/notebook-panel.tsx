import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUp } from 'lucide-react';
import { api } from './claude-runtime';

type NotebookReply = { ok: true; answer: string; sources: { number: number | null; text: string }[] } | { ok: false; error: string };
type Turn = { question: string; reply: Extract<NotebookReply, { ok: true }> };

export function NotebookPanel({ plan, mic, micNote, dictation }: {
  plan: string; mic: ReactNode; micNote: string;
  dictation: { current: (words: string) => void };
}) {
  const [question, setQuestion] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState('');
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (body.current) body.current.scrollTop = body.current.scrollHeight; }, [turns, waiting, error]);
  dictation.current = (words) => {
    if (!waiting) setQuestion((draft) => [draft, words].filter(Boolean).join(' ').slice(0, 500));
  };

  const ask = async () => {
    const text = question.trim();
    if (!text || waiting) return;
    setWaiting(true);
    setError('');
    try {
      const reply: NotebookReply = await api('/api/notebook', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ plan, question: text }),
      }).then((response) => response.json());
      if (reply.ok) {
        setTurns((previous) => [...previous, { question: text, reply }]);
        setQuestion('');
      } else setError(reply.error);
    } catch {
      setError('Could not reach the notebook. Try again.');
    } finally {
      setWaiting(false);
    }
  };

  return <>
    <div className="chat-title"><h2>Notebook</h2></div>
    <div className="sidepane-body chat-body" ref={body} aria-live="polite">
      {turns.map(({ question, reply }, index) => <div key={index}>
        <div className="msg you"><div className="bubble">{question}</div></div>
        <div className="msg ai">
          <div className="bubble" data-testid="notebook-answer">{reply.answer}</div>
          {!!reply.sources.length && <div className="notebook-sources" data-testid="notebook-sources">
            <strong>Sources</strong>
            <ul>{reply.sources.map(({ number, text }, i) => <li key={i}>{number === null ? '' : `[${number}] `}{text}</li>)}</ul>
          </div>}
        </div>
      </div>)}
      {waiting && <p className="dim" role="status">Asking the notebook…</p>}
      {error && <p className="chat-note" role="alert" data-testid="notebook-error">{error}</p>}
    </div>
    <div className="sidepane-foot">
      {micNote && <p className="chat-note mic" role="status">{micNote}</p>}
      <form className="chat-row" onSubmit={(event) => { event.preventDefault(); void ask(); }}>
        <input className="chat-input" data-testid="notebook-question" aria-label="Question for the notebook" placeholder="Ask a short question" maxLength={500}
          value={question} onChange={(event) => setQuestion(event.target.value)} disabled={waiting} />
        {mic}
        <button type="submit" className="send" aria-label="Ask the notebook" disabled={waiting || !question.trim()}><ArrowUp size={16} strokeWidth={2} /></button>
      </form>
    </div>
  </>;
}
