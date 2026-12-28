export const EMERGENCY_NUMBER = '112';

/** Same structural contract as the design system `EmergencyBar` call item. */
export interface EmergencyCall {
  readonly id: string;
  readonly label: string;
  readonly phone: string;
  readonly tone: 'danger' | 'neutral';
}

/** Digits, spaces and an optional leading plus, 3 to 20 chars. Anything else is never put in a `tel:` link. */
const PHONE_PATTERN = /^\+?[0-9 ]{3,20}$/;

/** Always starts with 112; the hospital call is added only for a well formed phone. */
export function buildEmergencyCalls(settings: {
  readonly hospitalPhone: string | null;
}): readonly EmergencyCall[] {
  const calls: EmergencyCall[] = [
    { id: 'emergency', label: 'Llamar al 112', phone: EMERGENCY_NUMBER, tone: 'danger' },
  ];
  const phone = settings.hospitalPhone;
  if (typeof phone === 'string' && PHONE_PATTERN.test(phone)) {
    calls.push({ id: 'hospital', label: 'Llamar al hospital', phone, tone: 'neutral' });
  }
  return calls;
}
