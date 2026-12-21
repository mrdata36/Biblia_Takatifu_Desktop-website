import type { PlanId } from './plans';

export interface CheckoutParams {
  deviceId: string | null;
  plan: PlanId | null;
}

function isPlanId(value: string | null): value is PlanId {
  return (
    value === '6_months' ||
    value === '1_year' ||
    value === 'church_1_year'
  );
}

export function parseCheckoutParams(queryString: string): CheckoutParams {
  const params = new URLSearchParams(queryString);
  const rawDeviceId = params.get('device_id')?.trim() ?? '';
  const rawPlan = params.get('plan');

  return {
    deviceId: rawDeviceId ? rawDeviceId.toUpperCase() : null,
    plan: isPlanId(rawPlan) ? rawPlan : null,
  };
}