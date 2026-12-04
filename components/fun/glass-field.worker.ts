import { fieldFromAlpha } from './glass-field';

// Builds the glass word's shape off the main thread; the page keeps animating (and shows the old word) meanwhile.
self.onmessage = (e: MessageEvent<{ id: number; alpha: Uint8Array; w: number; h: number }>) => {
  const { id, alpha, w, h } = e.data;
  const field = fieldFromAlpha(alpha, w, h);
  (self as unknown as Worker).postMessage({ id, ...field }, [field.data.buffer]);
};
