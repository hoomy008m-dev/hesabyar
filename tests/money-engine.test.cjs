'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

// Load the money engine in a Node environment.
const Money = require('../domain/money.js');

describe('HesabyarMoney engine', () => {
  describe('normalizeDigits', () => {
    it('converts Persian digits', () => {
      assert.equal(Money.normalizeDigits('۱۲۳۴۵۶۷۸۹۰'), '1234567890');
    });
    it('converts Arabic-Indic digits', () => {
      assert.equal(Money.normalizeDigits('١٢٣'), '123');
    });
    it('strips grouping separators', () => {
      assert.equal(Money.normalizeDigits('۱٬۲۳۴٬۵۶۷'), '1234567');
    });
  });

  describe('parseMoney / money', () => {
    it('parses plain integer', () => {
      assert.equal(Money.money('150000'), 150000);
    });
    it('parses Persian digits', () => {
      assert.equal(Money.money('۱۵۰۰۰۰'), 150000);
    });
    it('rejects decimals', () => {
      assert.throws(() => Money.money('12.5'), /عدد صحیح/);
    });
    it('rejects negative by default', () => {
      assert.throws(() => Money.money('-100'), /منفی/);
    });
    it('accepts negative when allowed', () => {
      assert.equal(Money.signedMoney('-100'), -100);
    });
    it('rejects unsafe integers', () => {
      assert.throws(() => Money.money(String(Number.MAX_SAFE_INTEGER + 10)), /محدوده/);
    });
  });

  describe('moneyValue (soft)', () => {
    it('returns 0 for empty', () => {
      assert.equal(Money.moneyValue(''), 0);
      assert.equal(Money.moneyValue(null), 0);
    });
    it('parses valid value', () => {
      assert.equal(Money.moneyValue('42000'), 42000);
    });
  });

  describe('safeIntegerSum / safeSignedIntegerSum', () => {
    it('sums non-negative values', () => {
      assert.equal(Money.safeIntegerSum([10, 20, 30]), 60);
    });
    it('rejects negative in non-signed sum', () => {
      assert.equal(Money.safeIntegerSum([10, -5]), null);
    });
    it('allows negative in signed sum', () => {
      assert.equal(Money.safeSignedIntegerSum([100, -30, 5]), 75);
    });
    it('returns null on overflow', () => {
      assert.equal(
        Money.safeIntegerSum([Number.MAX_SAFE_INTEGER, 1]),
        null
      );
    });
  });

  describe('lineAmount', () => {
    it('multiplies and rounds half-up', () => {
      assert.equal(Money.lineAmount(2.5, 1000), 2500);
      assert.equal(Money.lineAmount(1.5, 3), 5); // 4.5 → 5
    });
    it('rejects negative unit price', () => {
      assert.throws(() => Money.lineAmount(1, -100), /قیمت/);
    });
  });

  describe('percentAmount', () => {
    it('calculates tax with half-up rounding', () => {
      assert.equal(Money.percentAmount(1000, 9), 90);
      assert.equal(Money.percentAmount(1000, 9.5), 95);
    });
    it('rejects rate out of range', () => {
      assert.throws(() => Money.percentAmount(1000, 101), /نرخ/);
    });
  });

  describe('formatMoney', () => {
    it('formats with Persian grouping', () => {
      const result = Money.formatMoney(1234567);
      assert.match(result, /۱/); // contains Persian digit
    });
  });

  describe('safeAdd / safeSub', () => {
    it('adds safely', () => {
      assert.equal(Money.safeAdd(10, 20, 30), 60);
    });
    it('subtracts safely', () => {
      assert.equal(Money.safeSub(100, 40), 60);
    });
    it('returns null on overflow', () => {
      assert.equal(Money.safeAdd(Number.MAX_SAFE_INTEGER, 1), null);
    });
  });
});
