'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import { GlassButton, GlassCard } from '@zakisheriff/liquid-glass';
import '@zakisheriff/liquid-glass/styles.css';
import './minion.css';
import './chat/terminal.css';
import { resumeMinionUpdates, watchMinionView } from './live-updates';

type Message = { id: string; cursor?: number; direction: 'in' | 'out'; text: string; at: number;
  job?: string; action?: string; pending?: 'sending' | 'queued' | 'failed' };
type MessagePage = { messages: Message[]; cursor: number; jobs: { id: string }[]; latest_state: string | null };

function MessageText({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/[^\s<>]+)/g).map((part, i) => /^https?:\/\//.test(part)
    ? <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a> : part)}</>;
}

export default function Chat() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [pattern, setPattern] = useState<number[]>([]);
  const [unlocking, setUnlocking] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [connected, setConnected] = useState(false);
  const [working, setWorking] = useState(false);
  const [latestState, setLatestState] = useState('');
  const cursor = useRef(0);
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true);
  const generation = useRef(0);

  useEffect(() => {
    if (authenticated === false) return;
    return watchMinionView<MessagePage>(() => `/api/minion/messages?after=${cursor.current}`, {
      topic: 'messages',
      data: data => {
        cursor.current = data.cursor;
        setMessages(previous => {
          const merged = new Map(previous.map(m => [m.id, m]));
          data.messages.forEach((m: Message) => merged.set(m.id, m));
          return Array.from(merged.values()).sort((a, b) => a.at - b.at);
        });
        setAuthenticated(true); setConnected(true); setWorking(data.jobs.length > 0);
        setLatestState(data.latest_state || '');
        return data.messages.length === 200;
      },
      expired: () => {
        generation.current++;
        cursor.current = 0;
        setAuthenticated(false);
        setMessages([]);
        setWorking(false);
        setLatestState('');
        setError('');
      },
      connection: setConnected, error: () => setConnected(false),
    });
  }, [authenticated]);

  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${field.scrollHeight}px`;
    if (stick.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [authenticated, messages, text, working]);

  useEffect(() => {
    if (authenticated && window.matchMedia('(pointer: fine)').matches) input.current?.focus();
  }, [authenticated]);

  async function login(e: React.FormEvent) {
    e.preventDefault(); setUnlocking(true); setError('');
    try {
      const response = await fetch('/api/minion/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pattern }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setPattern([]); cursor.current = 0; setAuthenticated(true); resumeMinionUpdates();
    } catch (e) { setPattern([]); setError(e instanceof Error ? e.message : 'Could not sign in.'); }
    finally { setUnlocking(false); }
  }

  async function send(message?: Message) {
    if (!message && !text.trim()) return;
    const id = message?.id || `in:web:${crypto.randomUUID()}`;
    const outgoing: Message = { id, direction: 'in', text: message?.text || text.trim(), at: message?.at || Date.now() / 1000, pending: 'sending' };
    const currentGeneration = generation.current;
    if (!message) setText('');
    setError(''); stick.current = true;
    setMessages(previous => message
      ? previous.map(item => item.id === id ? outgoing : item)
      : [...previous, outgoing]);
    input.current?.focus();
    try {
      const response = await fetch('/api/minion/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id.replace('in:web:', ''), text: outgoing.text }) });
      const data = await response.json();
      if (currentGeneration !== generation.current) return;
      if (!response.ok) throw new Error(data.error || 'Message could not be sent.');
      setWorking(true);
      setMessages(previous => previous.map(m => m.id === id && m.pending ? { ...m, pending: 'queued' } : m));
    } catch (e) {
      if (currentGeneration !== generation.current) return;
      setMessages(previous => previous.map(m => m.id === id ? { ...m, pending: 'failed' } : m));
      setError(e instanceof Error ? e.message : 'Connection interrupted. Try sending it again.');
    }
  }

  if (authenticated !== true) return <main data-theme="light" className="minion-shell minion-lock">
    <GlassCard className="minion-login-surface" padding="26px" radius="30px" intensity={3}>
    <form onSubmit={login} className="minion-login">
      <div className="minion-wordmark"><span className="minion-mark">m</span>minion<span className="minion-private"><LockKeyhole size={13} /> private</span></div>
      <h1>Sign in.</h1><p>Continue your conversation with Minion.</p>
      {authenticated === null ? <p role="status">{connected ? 'Opening your conversation…' : 'Connecting…'}</p> : <>
        <p className="minion-pattern-hint" id="pattern-help">Tap your pattern in order.</p>
        <div className="minion-pattern" role="group" aria-label="Unlock pattern" aria-describedby="pattern-help">
          <svg viewBox="0 0 270 270" aria-hidden="true"><polyline points={pattern.map(dot => `${45 + dot % 3 * 90},${45 + Math.floor(dot / 3) * 90}`).join(' ')} /></svg>
          {['Top left', 'Top center', 'Top right', 'Middle left', 'Center', 'Middle right', 'Bottom left', 'Bottom center', 'Bottom right'].map((label, dot) => <button
            key={label} type="button" aria-label={label} aria-pressed={pattern.includes(dot)} disabled={unlocking}
            onClick={() => { if (!pattern.includes(dot)) { setPattern([...pattern, dot]); setError(''); } }}>
            <span>{pattern.includes(dot) ? pattern.indexOf(dot) + 1 : ''}</span>
          </button>)}
        </div>
        <div className="minion-pattern-actions"><button type="button" disabled={!pattern.length || unlocking} onClick={() => { setPattern([]); setError(''); }}>Clear</button>
          <span role="status">{unlocking ? 'Checking…' : `${pattern.length} selected`}</span></div>
        <GlassButton type="submit" variant="filled" tint="#007aff" className="minion-unlock" disabled={unlocking || pattern.length < 3}>{unlocking ? 'Opening…' : 'Open Minion'}</GlassButton>
        <small>Only you. This browser stays signed in for 30 days.</small>
      </>}
      {error && <p className="minion-error" role="alert">{error}</p>}
    </form></GlassCard>
  </main>;

  const incomplete = !working && ['failed', 'uncertain'].includes(latestState);

  return <main className="minion-shell minion-terminal">
    <h1 className="sr-only">Minion chat</h1>
    <div className="terminal-history" ref={scroll} onScroll={() => {
      const el = scroll.current;
      if (!el) return;
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
      el.toggleAttribute('data-scrolled', el.scrollTop > 1);
    }}>
      <div className="terminal-transcript terminal-width" role="log" aria-label="Conversation">
        {messages.map(message => {
          const fromMinion = message.direction === 'out';
          const author = fromMinion ? 'Minion' : 'You';
          return <div className={`terminal-line terminal-message${fromMinion ? ' terminal-minion' : ''}`} key={message.id}>
            <span aria-hidden="true" className="terminal-mark" title={author}>{fromMinion ? '<' : '>'}</span>
            <div className="terminal-message-text">
              <span className="sr-only">{author}: </span>
              <MessageText text={message.text} />
              {message.pending === 'failed' && <button type="button" className="terminal-retry" onClick={() => send(message)}>Retry</button>}
            </div>
          </div>;
        })}
        {working && <div className="terminal-line terminal-message terminal-minion" role="status">
          <span aria-hidden="true" className="terminal-mark" title="Minion">&lt;</span>
          <span aria-hidden="true">…</span>
          <span className="sr-only">Minion is working</span>
        </div>}
      </div>
    </div>
    <form className="terminal-width terminal-composer" onSubmit={e => { e.preventDefault(); send(); }}>
      <label className="sr-only" htmlFor="minion-message">Message Minion</label>
      <div className="terminal-line">
        {text.trim()
          ? <button className="terminal-mark terminal-send" type="submit" title="Send message" aria-label="Send message">&gt;</button>
          : <label className="terminal-mark terminal-send" htmlFor="minion-message"><span aria-hidden="true">&gt;</span></label>}
        <textarea id="minion-message" ref={input} value={text} onChange={e => setText(e.target.value)} rows={1} maxLength={8000}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
      </div>
      {error && <p className="terminal-error" role="alert">{error}</p>}
      {incomplete && <p className="terminal-error" role="status">The last request didn’t finish. Send a follow-up to check where it stopped.</p>}
    </form>
  </main>;
}
