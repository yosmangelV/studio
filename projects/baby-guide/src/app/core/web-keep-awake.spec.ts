import { describe, expect, it, vi } from 'vitest';
import { WakeLockSentinelLike, WebKeepAwake } from './web-keep-awake';

class FakeSentinel implements WakeLockSentinelLike {
  private listeners: (() => void)[] = [];
  release = vi.fn(async () => undefined);
  addEventListener(_type: 'release', listener: () => void): void {
    this.listeners.push(listener);
  }
  systemRelease(): void {
    this.listeners.forEach((l) => l());
  }
}

function setup(options: { visible?: boolean; reject?: boolean } = {}) {
  const sentinels: FakeSentinel[] = [];
  const request = vi.fn(async (_type: 'screen') => {
    if (options.reject) throw new DOMException('denied', 'NotAllowedError');
    const s = new FakeSentinel();
    sentinels.push(s);
    return s;
  });
  const handlers = new Set<() => void>();
  const doc = {
    visibilityState: (options.visible === false ? 'hidden' : 'visible') as DocumentVisibilityState,
    addEventListener: vi.fn((_t: string, h: () => void) => handlers.add(h)),
    removeEventListener: vi.fn((_t: string, h: () => void) => handlers.delete(h)),
  };
  const keepAwake = new WebKeepAwake({ wakeLock: { request } }, doc as never);
  const fire = async () => {
    handlers.forEach((h) => h());
    await new Promise((r) => setTimeout(r));
  };
  return { keepAwake, request, sentinels, doc, handlers, fire };
}

describe('WebKeepAwake', () => {
  it('is unsupported without wakeLock and enable does nothing', async () => {
    const doc = { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const keepAwake = new WebKeepAwake({}, doc as never);
    await keepAwake.enable();
    expect(keepAwake.supported).toBe(false);
    expect(keepAwake.active()).toBe(false);
  });

  it('enable requests the screen lock and becomes active', async () => {
    const { keepAwake, request } = setup();
    await keepAwake.enable();
    expect(request).toHaveBeenCalledWith('screen');
    expect(keepAwake.active()).toBe(true);
  });

  it('turns inactive when the system releases the lock', async () => {
    const { keepAwake, sentinels } = setup();
    await keepAwake.enable();
    sentinels[0].systemRelease();
    expect(keepAwake.active()).toBe(false);
  });

  it('requests again on visibilitychange when visible and wanted', async () => {
    const { keepAwake, request, sentinels, fire } = setup();
    await keepAwake.enable();
    sentinels[0].systemRelease();
    await fire();
    expect(request).toHaveBeenCalledTimes(2);
    expect(keepAwake.active()).toBe(true);
  });

  it('does not request while hidden', async () => {
    const { keepAwake, request, fire, doc } = setup({ visible: false });
    await keepAwake.enable();
    expect(request).not.toHaveBeenCalled();
    await fire();
    expect(request).not.toHaveBeenCalled();
    doc.visibilityState = 'visible';
    await fire();
    expect(request).toHaveBeenCalledTimes(1);
    expect(keepAwake.active()).toBe(true);
  });

  it('disable releases the lock and does not request again', async () => {
    const { keepAwake, request, sentinels, fire } = setup();
    await keepAwake.enable();
    await keepAwake.disable();
    expect(sentinels[0].release).toHaveBeenCalled();
    expect(keepAwake.active()).toBe(false);
    await fire();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('does not duplicate requests when already holding the lock', async () => {
    const { keepAwake, request, fire } = setup();
    await keepAwake.enable();
    await fire();
    await keepAwake.enable();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('swallows a rejected request and stays inactive', async () => {
    const { keepAwake } = setup({ reject: true });
    await expect(keepAwake.enable()).resolves.toBeUndefined();
    expect(keepAwake.active()).toBe(false);
  });

  it('destroy removes the listener', () => {
    const { keepAwake, handlers, doc } = setup();
    expect(handlers.size).toBe(1);
    keepAwake.destroy();
    expect(doc.removeEventListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    expect(handlers.size).toBe(0);
  });
});
