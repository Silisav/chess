import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLive } from './live';

/** Stands in for a connection, so that a test can break it. */
class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (event: { data: string }) => void;
  readonly address: string;
  readonly protocols: string[];

  constructor(address: string, protocols: string[]) {
    this.address = address;
    this.protocols = protocols;
    FakeSocket.all.push(this);
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
}

const newPage = () => Object.assign(new EventTarget(), { visibilityState: 'visible' });
let page = newPage();
const latest = () => FakeSocket.all.at(-1) as FakeSocket;

function start() {
  const onNews = vi.fn();
  const live = createLive(onNews);
  live.use('family.token');
  return { live, onNews };
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  page = newPage();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('document', page);
  vi.stubGlobal('location', { origin: 'https://example.test' });
  vi.stubGlobal('addEventListener', () => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the live connection', () => {
  it('keeps the key out of the address', () => {
    start();
    expect(latest().address).toBe('wss://example.test/api/live');
    expect(latest().protocols).toContain('family.token');
  });

  it('asks for news after connecting and whenever there is some', () => {
    const { onNews } = start();
    latest().open();
    latest().onmessage?.({ data: 'news' });
    latest().onmessage?.({ data: 'pong' });
    expect(onNews).toHaveBeenCalledTimes(2);
  });

  it('connects again after a break, waiting longer each time it fails', () => {
    start();
    latest().open();
    latest().close();
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(2);
    latest().close();
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(2);
    vi.advanceTimersByTime(1000);
    expect(FakeSocket.all).toHaveLength(3);
  });

  it('notices a connection that is dead but was never closed', () => {
    start();
    latest().open();
    vi.advanceTimersByTime(20_000);
    expect(latest().sent).toEqual(['ping']);
    latest().onmessage?.({ data: 'pong' });
    vi.advanceTimersByTime(20_000);
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(21_000);
    expect(FakeSocket.all).toHaveLength(2);
  });

  it('is only there while someone looks, and only in a family', () => {
    const { live } = start();
    const first = latest();
    first.open();
    page.visibilityState = 'hidden';
    page.dispatchEvent(new Event('visibilitychange'));
    expect(first.readyState).toBe(3);
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(1);
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    expect(FakeSocket.all).toHaveLength(2);
    live.use(undefined);
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(2);
    expect(latest().readyState).toBe(3);
  });
});
