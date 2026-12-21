import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCheckoutParams } from '../checkoutParams';
import { PLAN_MAP } from '../plans';

describe('checkout query parameters', () => {
  it('normalizes a device ID and selects the 15,000 TZS church plan', () => {
    const checkout = parseCheckoutParams(
      '?device_id=%20dev-1234-abcd%20&plan=church_1_year',
    );
    assert.deepEqual(checkout, {
      deviceId: 'DEV-1234-ABCD',
      plan: 'church_1_year',
    });
    if (checkout.plan) {
      assert.equal(PLAN_MAP[checkout.plan].amount_tzs, 15_000);
    }
  });

  it('accepts each supported plan', () => {
    for (const plan of ['6_months', '1_year', 'church_1_year'] as const) {
      assert.equal(parseCheckoutParams(`?plan=${plan}`).plan, plan);
    }
  });

  it('ignores unknown plans and treats missing values as absent', () => {
    assert.deepEqual(parseCheckoutParams('?plan=invalid'), {
      deviceId: null,
      plan: null,
    });
    assert.deepEqual(parseCheckoutParams(''), {
      deviceId: null,
      plan: null,
    });
  });
});