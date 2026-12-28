import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { CLOCK } from './clock';

describe('CLOCK', () => {
  it('reads the system time by default', () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);
    try {
      expect(TestBed.inject(CLOCK).now()).toBe(1_700_000_000_000);
    } finally {
      vi.useRealTimers();
    }
  });

  it('can be replaced with a fake clock', () => {
    TestBed.configureTestingModule({ providers: [{ provide: CLOCK, useValue: { now: () => 42 } }] });
    expect(TestBed.inject(CLOCK).now()).toBe(42);
  });
});
