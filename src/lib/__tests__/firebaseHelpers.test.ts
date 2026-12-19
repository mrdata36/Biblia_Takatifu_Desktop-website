import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateLicenseKey,
  generateOrderCode,
  isValidHttpUrl,
  isValidLicenseKey,
  isValidOrderCode,
  normalizeWhatsappNumber,
} from '../licenseKeys';
import { buildWhatsappMessage } from '../format';

describe('Biblia Takatifu Firebase helpers', () => {
  it('generates unambiguous BTK license keys (no O, 0, I, 1)', () => {
    for (let i = 0; i < 50; i++) {
      const key = generateLicenseKey();
      assert.equal(isValidLicenseKey(key), true, `Expected valid key: ${key}`);
      assert.equal(/[O0I1]/.test(key.slice(4)), false);
    }
  });

  it('generates valid ORD order codes', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateOrderCode();
      assert.equal(isValidOrderCode(code), true, `Expected valid order code: ${code}`);
    }
    assert.equal(isValidOrderCode('bad-code'), false);
  });

  it('accepts only http/https release URLs and rejects javascript/data URIs', () => {
    assert.equal(isValidHttpUrl('https://github.com/mrdatatech/releases/app.exe'), true);
    assert.equal(isValidHttpUrl('http://example.com/app.deb'), true);
    assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
    assert.equal(isValidHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isValidHttpUrl('not-a-url'), false);
  });

  it('normalizes Tanzanian WhatsApp phone numbers to 255 format', () => {
    assert.equal(normalizeWhatsappNumber('0712 345 678'), '255712345678');
    assert.equal(normalizeWhatsappNumber('+255 755 000 111'), '255755000111');
    assert.equal(normalizeWhatsappNumber(''), '');
  });

  it('formats WhatsApp approval message with correct device-limit warning', () => {
    const single = buildWhatsappMessage({
      customerName: 'Neema',
      orderCode: 'ORD-ABCD-EFGH',
      planName: 'Mwaka 1 (Binafsi)',
      licenseKey: 'BTK-2345-6789-ABCD',
      maxDevices: 1,
    });
    assert.match(single, /Device 1/);
    assert.match(single, /BTK-2345-6789-ABCD/);

    const church = buildWhatsappMessage({
      customerName: 'Kanisa',
      orderCode: 'ORD-JKLM-NPQR',
      planName: 'Kanisa / Timu (Mwaka 1)',
      licenseKey: 'BTK-WXYZ-2345-6789',
      maxDevices: 4,
    });
    assert.match(church, /kompyuta 4/);
    assert.match(church, /kompyuta ya 5/);
  });
});
