'use client';

type Listener = { refresh: () => void; connection?: (online: boolean) => void; expired: () => void; topic?: 'messages' };
const listeners = new Set<Listener>();
let stream: AbortController | null = null;
let cursor = '';
let messageRevision = '';
let online = false;
let signedOut = false;
let session = 0;

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
    if (signal.aborted) done();
  });
}

function changed(messages = true) {
  listeners.forEach(listener => { if (messages || !listener.topic) listener.refresh(); });
}

function connection(value: boolean) {
  online = value;
  listeners.forEach(listener => listener.connection?.(value));
}

export function expireMinionUpdates() {
  if (signedOut) return;
  signedOut = true;
  session++;
  cursor = '';
  messageRevision = '';
  stream?.abort();
  stream = null;
  connection(false);
  listeners.forEach(listener => listener.expired());
}

export function resumeMinionUpdates() {
  signedOut = false;
  session++;
  start();
}

function visibilityChanged() {
  if (!document.hidden) { start(); return; }
  stream?.abort();
  stream = null;
  online = false;
}

function start() {
  if (signedOut || stream || !listeners.size || document.hidden) return;
  const controller = new AbortController();
  stream = controller;
  const { signal } = controller;
  void (async () => {
    while (!signal.aborted) {
      let retry = 250;
      try {
        const response = await fetch('/api/minion/updates', { cache: 'no-store', signal,
          headers: cursor ? { 'Last-Event-ID': cursor } : undefined });
        if (signal.aborted) return;
        if (response.status === 401) { expireMinionUpdates(); return; }
        if (!response.ok || !response.body) throw new Error('Minion update stream unavailable.');
        if (!online && cursor) changed();
        connection(true);
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffered = '';
        while (!signal.aborted) {
          const { done, value } = await reader.read();
          if (done || signal.aborted) break;
          buffered += value;
          let boundary: number;
          while ((boundary = buffered.indexOf('\n\n')) >= 0) {
            const frame = buffered.slice(0, boundary);
            buffered = buffered.slice(boundary + 2);
            if (frame.startsWith('event: expired')) { expireMinionUpdates(); return; }
            if (frame === ': busy') retry = 2000;
            const id = frame.match(/^id: (.+)$/m)?.[1];
            if (id && id !== cursor) {
              const nextMessages = `${id.split(':')[0]}:${frame.match(/^data: (\d+)$/m)?.[1] || ''}`;
              const messagesChanged = nextMessages !== messageRevision;
              cursor = id;
              messageRevision = nextMessages;
              changed(messagesChanged);
            }
          }
        }
      } catch {
        if (signal.aborted) return;
        connection(false);
        retry = 2000;
      }
      await delay(retry, signal);
    }
  })();
}

export function watchMinionView<T>(url: () => string, options: {
  data: (data: T) => boolean | void;
  expired: () => void;
  error?: (message: string) => void;
  connection?: (online: boolean) => void;
  topic?: 'messages';
}) {
  const controller = new AbortController();
  const { signal } = controller;
  let running = false;
  let dirty = false;
  const listener: Listener = {
    topic: options.topic,
    connection: options.connection,
    expired: options.expired,
    refresh: () => {
      dirty = true;
      if (running || signal.aborted) return;
      running = true;
      void (async () => {
        try {
          while (dirty && !signal.aborted) {
            dirty = false;
            const currentSession = session;
            const response = await fetch(url(), { cache: 'no-store', signal });
            if (signal.aborted) return;
            if (currentSession !== session) continue;
            if (response.status === 401) { expireMinionUpdates(); return; }
            const data = await response.json();
            if (signal.aborted) return;
            if (currentSession !== session) continue;
            if (!response.ok) throw new Error(data.error || 'Minion view unavailable.');
            if (options.data(data) === true) dirty = true;
            await delay(100, signal);
          }
        } catch (error) {
          if (!signal.aborted) options.error?.(error instanceof Error ? error.message : 'Connection interrupted.');
        } finally { running = false; }
      })();
    },
  };
  if (!listeners.size) document.addEventListener('visibilitychange', visibilityChanged);
  listeners.add(listener);
  if (signedOut) listener.expired();
  else {
    if (cursor && online) listener.refresh();
    start();
  }
  return () => {
    controller.abort();
    listeners.delete(listener);
    if (!listeners.size) {
      document.removeEventListener('visibilitychange', visibilityChanged);
      stream?.abort();
      stream = null;
      online = false;
      cursor = '';
      messageRevision = '';
    }
  };
}
