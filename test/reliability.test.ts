import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEimzo, EimzoError, parseCertificateInfo, type EimzoRequest, type PfxKey } from '../src';
import { fakeTransport, PFX_ALIAS, VERSION_486 } from './helpers';

const key = { type: 'pfx', disk: 'C:\\', path: 'DSKEYS', name: 'key1', alias: PFX_ALIAS } as PfxKey;
const count = (calls: EimzoRequest[], name: string) => calls.filter((c) => c.name === name).length;

describe('перезапуск E-IMZO', () => {
  it.each(['NOT_INSTALLED', 'TIMEOUT'] as const)('после %s API-ключи устанавливаются заново', async (code) => {
    let down = true;
    const { transport, calls } = fakeTransport({
      version: VERSION_486,
      apikey: { success: true },
      'pfx.list_all_certificates': () => {
        if (down) throw new EimzoError(code);
        return { success: true, certificates: [] };
      },
    });
    const eimzo = createEimzo({ transport, apiKeys: { localhost: 'K' } });
    await expect(eimzo.listKeys()).rejects.toMatchObject({ code });
    down = false;
    await eimzo.listKeys();
    await eimzo.listKeys();
    expect(count(calls, 'apikey')).toBe(2);
  });

  it('обычная ошибка плагина не сбрасывает init', async () => {
    const { transport, calls } = fakeTransport({
      version: VERSION_486,
      'pfx.list_all_certificates': { success: false, reason: 'no disk' },
    });
    const eimzo = createEimzo({ transport });
    await expect(eimzo.listKeys()).rejects.toMatchObject({ code: 'EIMZO_ERROR' });
    await expect(eimzo.listKeys()).rejects.toMatchObject({ code: 'EIMZO_ERROR' });
    expect(count(calls, 'version')).toBe(1);
  });

  it('поздний отказ старого вызова не сбрасывает новый init', async () => {
    const fails: ((e: unknown) => void)[] = [];
    const { transport, calls } = fakeTransport({
      version: VERSION_486,
      'x.slow': () => new Promise((_, reject) => fails.push(reject)),
      'x.ok': { success: true },
    });
    const eimzo = createEimzo({ transport });
    await eimzo.init();
    const first = eimzo.call('x', 'slow').catch(() => undefined);
    const second = eimzo.call('x', 'slow').catch(() => undefined);
    await vi.waitFor(() => expect(fails).toHaveLength(2));
    fails[0](new EimzoError('NOT_INSTALLED'));
    await first;
    await eimzo.call('x', 'ok');
    fails[1](new EimzoError('NOT_INSTALLED'));
    await second;
    await eimzo.call('x', 'ok');
    expect(count(calls, 'version')).toBe(2);
  });

  it('перезапуск между вызовами: автоперезагрузка ключа сначала возвращает API-ключи', async () => {
    let loads = 0;
    const { transport, calls } = fakeTransport({
      version: VERSION_486,
      apikey: { success: true },
      'pfx.load_key': () => ({ success: true, keyId: `K${++loads}` }),
      'pkcs7.create_pkcs7': (req) =>
        req.arguments![1] === 'K1' ? { success: false, status: -1010 } : { success: true, pkcs7_64: 'P' },
    });
    const eimzo = createEimzo({ transport, apiKeys: { localhost: 'K' } });
    await eimzo.loadKey(key);
    await expect(eimzo.sign('x')).resolves.toBe('P');
    expect(calls.map((c) => c.name)).toEqual([
      ...['version', 'apikey', 'load_key', 'create_pkcs7'],
      ...['version', 'apikey', 'load_key', 'create_pkcs7'],
    ]);
  });
});

describe('таймаут по умолчанию', () => {
  /** E-IMZO принимает соединение, но на вызов `hang` не отвечает. */
  function hangingWebSocket(hang: string) {
    const replies: Record<string, object> = {
      version: VERSION_486,
      load_key: { success: true, keyId: 'K1' },
      create_pkcs7: { success: true, pkcs7_64: 'P' },
    };
    return class {
      onopen: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      constructor() {
        queueMicrotask(() => this.onopen?.());
      }
      send(data: string) {
        const { name } = JSON.parse(data) as EimzoRequest;
        if (name !== hang) queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(replies[name]) }));
      }
      close() {}
    } as unknown as typeof WebSocket;
  }
  const outcome = (promise: Promise<unknown>) => {
    const result = { value: 'pending' as unknown };
    promise.then(
      (value) => (result.value = value),
      (error: unknown) => (result.value = error),
    );
    return result;
  };

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it.each(['version', 'list_all_certificates'])('зависший %s завершается TIMEOUT', async (hang) => {
    const result = outcome(createEimzo({ WebSocketImpl: hangingWebSocket(hang) }).listKeys());
    await vi.advanceTimersByTimeAsync(30_000);
    expect(result.value).toMatchObject({ code: 'TIMEOUT' });
  });

  it('зависший unload_key не блокирует очередь навсегда', async () => {
    const eimzo = createEimzo({ WebSocketImpl: hangingWebSocket('unload_key') });
    await eimzo.loadKey(key);
    const unload = outcome(eimzo.unloadKey());
    const sign = outcome(eimzo.sign('x'));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(unload.value).toMatchObject({ code: 'TIMEOUT' });
    expect(sign.value).toBe('P');
  });

  it.each(['load_key', 'verify_password', 'create_pkcs7'])('%s ждёт пользователя без ограничения', async (hang) => {
    const eimzo = createEimzo({ WebSocketImpl: hangingWebSocket(hang) });
    const result = outcome(
      eimzo.loadKey(key, { verifyPassword: hang === 'verify_password' }).then(() => eimzo.sign('x')),
    );
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(result.value).toBe('pending');
  });

  it('call() ждёт без ограничения: функция может открыть окно пароля', async () => {
    const result = outcome(createEimzo({ WebSocketImpl: hangingWebSocket('custom') }).call('x', 'custom'));
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(result.value).toBe('pending');
  });

  it('timeoutMs: 0 отключает таймаут', async () => {
    const result = outcome(createEimzo({ WebSocketImpl: hangingWebSocket('version'), timeoutMs: 0 }).init());
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(result.value).toBe('pending');
  });
});

describe('apiKeys', () => {
  const ok = { version: VERSION_486, apikey: { success: true } };

  it('строка «домен=ключ» через запятую (переменная окружения)', async () => {
    const { transport, calls } = fakeTransport(ok);
    await createEimzo({ transport, apiKeys: ' localhost = K1 , site.uz=K2, ' }).init();
    expect(calls[1].arguments).toEqual(['localhost', 'K1', 'site.uz', 'K2']);
  });

  it('пустая строка — apikey не вызывается', async () => {
    const { transport, calls } = fakeTransport(ok);
    await createEimzo({ transport, apiKeys: ' ' }).init();
    expect(count(calls, 'apikey')).toBe(0);
  });

  it.each([
    ['строка без «=»', 'localhost'],
    ['пустой ключ', 'localhost='],
    ['нечётный список', ['localhost', 'K1', 'site.uz']],
    ['не задан ключ домена', { 'site.uz': undefined as unknown as string }],
  ])('%s — API_KEY_REJECTED без вызова apikey', async (_, apiKeys) => {
    const { transport, calls } = fakeTransport(ok);
    await expect(createEimzo({ transport, apiKeys }).init()).rejects.toMatchObject({
      code: 'API_KEY_REJECTED',
      reason: expect.stringContaining('apiKeys') as string,
    });
    expect(count(calls, 'apikey')).toBe(0);
  });
});

it('экранированная запятая в имени не разрывает атрибут и показывается без «\\»', () => {
  const info = parseCertificateInfo('cn=a,o=ooo romashka\\, t=x\\, llc,t=director,uid=1');
  expect(info).toMatchObject({ O: 'OOO ROMASHKA, T=X, LLC', T: 'DIRECTOR' });
});
