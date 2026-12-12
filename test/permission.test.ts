import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEimzo, createWebSocketTransport, getLocalNetworkPermission } from '../src';

const stubPermission = (query: () => Promise<{ state: string }>) =>
  vi.stubGlobal('navigator', { permissions: { query: vi.fn(query) } });

/** Соединение, которое браузер закрывает сразу (блокировка или E-IMZO не запущен). */
function failingWebSocket(event: 'error' | 'close') {
  return class {
    onerror: (() => void) | null = null;
    onclose: ((e: { code: number }) => void) | null = null;
    constructor() {
      queueMicrotask(() => (event === 'error' ? this.onerror?.() : this.onclose?.({ code: 1006 })));
    }
    close() {}
  } as unknown as typeof WebSocket;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('доступ к локальной сети (Chrome 147+)', () => {
  it.each(['error', 'close'] as const)('запрет пользователя — PERMISSION_DENIED (%s)', async (event) => {
    stubPermission(async () => ({ state: 'denied' }));
    const eimzo = createEimzo({ WebSocketImpl: failingWebSocket(event), locale: 'en' });
    await expect(eimzo.listKeys()).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
      message: expect.stringContaining('browser blocked') as string,
    });
  });

  it.each(['granted', 'prompt'])('разрешение %s — причина в самом E-IMZO: NOT_INSTALLED', async (state) => {
    stubPermission(async () => ({ state }));
    const transport = createWebSocketTransport({ WebSocketImpl: failingWebSocket('close') });
    await expect(transport({ name: 'version' })).rejects.toMatchObject({ code: 'NOT_INSTALLED', wsCode: 1006 });
  });

  it('getLocalNetworkPermission возвращает состояние разрешения loopback-network', async () => {
    stubPermission(async () => ({ state: 'prompt' }));
    await expect(getLocalNetworkPermission()).resolves.toBe('prompt');
    expect(navigator.permissions.query).toHaveBeenCalledWith({ name: 'loopback-network' });
  });

  it('браузер без такого разрешения — unsupported', async () => {
    stubPermission(() => Promise.reject(new TypeError('unknown permission')));
    await expect(getLocalNetworkPermission()).resolves.toBe('unsupported');
    vi.stubGlobal('navigator', undefined);
    await expect(getLocalNetworkPermission()).resolves.toBe('unsupported');
  });

  /** Пока браузер спрашивает разрешение, `open` не приходит. */
  function waitingWebSocket() {
    const sockets: { onopen?: () => void }[] = [];
    const WS = class {
      onopen?: () => void;
      constructor() {
        sockets.push(this);
      }
      send() {}
      close() {}
    } as unknown as typeof WebSocket;
    return { WS, sockets };
  }

  it('таймаут по умолчанию отсчитывается после ответа на запрос браузера', async () => {
    vi.useFakeTimers();
    const { WS, sockets } = waitingWebSocket();
    const failed = vi.fn();
    createEimzo({ WebSocketImpl: WS }).init().catch(failed);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(failed).not.toHaveBeenCalled();
    sockets[0].onopen?.();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ code: 'TIMEOUT' }));
  });

  it('свой timeoutMs ограничивает и подключение', async () => {
    vi.useFakeTimers();
    const failed = vi.fn();
    createEimzo({ WebSocketImpl: waitingWebSocket().WS, timeoutMs: 100 }).init().catch(failed);
    await vi.advanceTimersByTimeAsync(100);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ code: 'TIMEOUT' }));
  });
});
