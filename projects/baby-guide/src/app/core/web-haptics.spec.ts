import { describe, expect, it, vi } from 'vitest';
import { ALERT_VIBRATION_PATTERN } from './haptics';
import { WebHaptics } from './web-haptics';

describe('WebHaptics', () => {
  it('is supported and vibrates with the pattern', () => {
    const vibrate = vi.fn(() => true);
    const haptics = new WebHaptics({ vibrate });
    haptics.vibrate(ALERT_VIBRATION_PATTERN);
    expect(haptics.supported).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([...ALERT_VIBRATION_PATTERN]);
  });

  it('is unsupported and does nothing without navigator or vibrate', () => {
    expect(new WebHaptics(undefined).supported).toBe(false);
    const haptics = new WebHaptics({} as Pick<Navigator, 'vibrate'>);
    expect(haptics.supported).toBe(false);
    expect(() => haptics.vibrate([100])).not.toThrow();
    expect(() => new WebHaptics(undefined).vibrate([100])).not.toThrow();
  });

  it('does not throw when vibrate throws or returns false', () => {
    const throwing = new WebHaptics({
      vibrate: () => {
        throw new Error('blocked');
      },
    });
    expect(() => throwing.vibrate([100])).not.toThrow();
    const refusing = new WebHaptics({ vibrate: () => false });
    expect(() => refusing.vibrate([100])).not.toThrow();
  });
});
