import { describe, expect, it } from 'vitest';
import { createEimzo } from '../src';
import { createMockTransport } from '../src/testing';

describe('eimzo-ts/testing', () => {
  it('проходит весь сценарий: список, загрузка, подпись, выгрузка', async () => {
    const eimzo = createEimzo({ transport: createMockTransport() });
    const keys = await eimzo.listKeys();
    expect(keys.map((key) => key.expired)).toEqual([false, true]);
    await eimzo.loadKey(keys[0]);
    const attached = await eimzo.sign('Hello');
    const detached = await eimzo.sign('Hello', { detached: true });
    expect(atob(attached)).toContain('Hello');
    expect(atob(detached)).not.toContain('Hello');
    await eimzo.unloadKey();
    expect(eimzo.keyId).toBeNull();
  });

  it.each(['CANCELLED', 'WRONG_PASSWORD'] as const)('failWith: %s', async (failWith) => {
    const eimzo = createEimzo({ transport: createMockTransport({ failWith }) });
    const [key] = await eimzo.listKeys();
    await eimzo.loadKey(key);
    await expect(eimzo.sign('x')).rejects.toMatchObject({ code: failWith });
    await expect(eimzo.loadKey(key, { verifyPassword: true })).rejects.toMatchObject({ code: failWith });
  });

  it('проверка пароля проходит, носителей нет, API-ключи принимаются', async () => {
    const eimzo = createEimzo({ transport: createMockTransport(), apiKeys: { localhost: 'K' } });
    const [key] = await eimzo.listKeys();
    const keyId = await eimzo.loadKey(key, { verifyPassword: true });
    expect(eimzo.keyId).toBe(keyId);
    await expect(eimzo.listDevices()).resolves.toEqual({ idcard: false, baikey: false, ckc: false });
  });

  it('незагруженный keyId — KEY_NOT_FOUND при подписи и выгрузке', async () => {
    const eimzo = createEimzo({ transport: createMockTransport() });
    await expect(eimzo.sign('x', { keyId: 'nope' })).rejects.toMatchObject({ code: 'KEY_NOT_FOUND' });
    await expect(eimzo.call('pfx', 'unload_key', ['nope'])).rejects.toMatchObject({ code: 'KEY_NOT_FOUND' });
  });

  it('неизвестная функция — EIMZO_ERROR, как у настоящего E-IMZO', async () => {
    const eimzo = createEimzo({ transport: createMockTransport() });
    await expect(eimzo.call('x', 'y')).rejects.toMatchObject({ code: 'EIMZO_ERROR' });
  });
});
