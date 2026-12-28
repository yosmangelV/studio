import { describe, expect, it } from 'vitest';
import { buildEmergencyCalls, EMERGENCY_NUMBER } from './emergency-calls';

const EMERGENCY = { id: 'emergency', label: 'Llamar al 112', phone: EMERGENCY_NUMBER, tone: 'danger' };

describe('buildEmergencyCalls', () => {
  it('returns only 112 when there is no phone', () => {
    expect(buildEmergencyCalls({ hospitalPhone: null })).toEqual([EMERGENCY]);
  });

  it.each(['000 000 000', '+00 000 000 000', '000'])('adds the hospital after 112 for %s', (phone) => {
    expect(buildEmergencyCalls({ hospitalPhone: phone })).toEqual([
      EMERGENCY,
      { id: 'hospital', label: 'Llamar al hospital', phone, tone: 'neutral' },
    ]);
  });

  it.each([
    '',
    '  ',
    '12',
    '0'.repeat(21),
    '000;000',
    '000,000',
    '000-000-000',
    '(000) 000',
    '000#1',
    '*31#000',
    '++000000',
    '000+000',
    'abc',
    '000 000\n000',
    '000 000\n',
    'tel:000000',
    'javascript:alert(1)',
    '000 000<script>',
    '٠٠٠٠٠٠',
  ])('ignores the hostile or malformed phone %j', (phone) => {
    expect(buildEmergencyCalls({ hospitalPhone: phone })).toEqual([EMERGENCY]);
  });

  it.each(['   ', '+   ', '1234567890123456', '+1 234 567 890 123 456'])(
    'drops %j, which the design system bar would not render',
    (hospitalPhone) => {
      expect(buildEmergencyCalls({ hospitalPhone })).toHaveLength(1);
    },
  );

  it('keeps a 15 digit phone written with spaces', () => {
    const calls = buildEmergencyCalls({ hospitalPhone: '+000 000 000 000 000' });
    expect(calls.map((c) => c.id)).toEqual(['emergency', 'hospital']);
  });
});
