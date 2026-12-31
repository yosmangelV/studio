export const EMERGENCY_NUMBER = '112';

/** Same structural contract as the design system `EmergencyBar` call item. */
export interface EmergencyCall {
  readonly id: string;
  readonly label: string;
  readonly phone: string;
  readonly tone: 'danger' | 'neutral';
}

/** Only digits, spaces and an optional leading plus are accepted as input. */
const PHONE_INPUT_PATTERN = /^\+?[0-9 ]+$/;
/** After removing spaces: the same rule the design system `EmergencyBar` applies before building a `tel:` link. */
const DIALABLE_PATTERN = /^\+?\d{3,15}$/;

/** True when the design system bar will render a call link for this phone. */
export function isDialablePhone(phone: unknown): phone is string {
  return (
    typeof phone === 'string' &&
    PHONE_INPUT_PATTERN.test(phone) &&
    DIALABLE_PATTERN.test(phone.replace(/ /g, ''))
  );
}

/** Always starts with 112; the hospital call is added only for a well formed phone. */
export function buildEmergencyCalls(settings: {
  readonly hospitalPhone: string | null;
}): readonly EmergencyCall[] {
  const calls: EmergencyCall[] = [
    { id: 'emergency', label: 'Llamar al 112', phone: EMERGENCY_NUMBER, tone: 'danger' },
  ];
  const phone = settings.hospitalPhone;
  if (isDialablePhone(phone)) {
    calls.push({ id: 'hospital', label: 'Llamar al hospital', phone, tone: 'neutral' });
  }
  return calls;
}
