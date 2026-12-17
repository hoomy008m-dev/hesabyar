/**
 * Hesabyar Money Engine
 * --------------------
 * Centralized, integer-only monetary calculations.
 *
 * Design rules (from product vision):
 * - No floating-point accumulation for money.
 * - Prefer Number.isSafeInteger; use BigInt only when values may exceed
 *   Number.MAX_SAFE_INTEGER (rare for everyday Iranian Rial amounts).
 * - Amounts are stored and computed in the smallest currency unit (Rial).
 * - Negative amounts are allowed only for explicit adjustment / reversal
 *   operations; ordinary income/expense/transfer paths reject them.
 * - Rounding is explicit and documented (half-up via Math.round).
 * - Persian / Arabic-Indic digits are normalized on input.
 *
 * This module is intentionally dependency-free so it can be loaded early
 * and used by both the core app and business-operations.
 */
(function (global) {
  'use strict';

  const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  const ARABIC_DIGITS  = '٠١٢٣٤٥٦٧٨٩';

  /**
   * Normalize Persian / Arabic-Indic digits and common separators to ASCII.
   * @param {unknown} value
   * @returns {string}
   */
  function normalizeDigits(value) {
    let s = String(value ?? '');
    s = s.replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));
    s = s.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
    // Remove grouping separators, keep decimal point for intermediate use.
    s = s.replace(/[٬،,\s]/g, '').replace(/٫/g, '.');
    return s;
  }

  /**
   * Parse a user-facing money string into a safe integer (Rial).
   * Rejects non-integers and values outside the safe integer range.
   *
   * @param {unknown} value
   * @param {{ allowNegative?: boolean }} [options]
   * @returns {number} safe integer
   * @throws {Error} when invalid
   */
  function parseMoney(value, options = {}) {
    const allowNegative = options.allowNegative === true;
    const raw = normalizeDigits(value).trim();

    if (raw === '' || raw === '-' || raw === '+') {
      throw new Error('مبلغ وارد نشده است.');
    }

    // Reject explicit decimals for money (Rial has no fractional subunit in this system).
    if (raw.includes('.')) {
      throw new Error('مبلغ باید عدد صحیح باشد (ریال).');
    }

    const n = Number(raw);

    if (!Number.isFinite(n)) {
      throw new Error('مبلغ نامعتبر است.');
    }

    if (!Number.isSafeInteger(n)) {
      throw new Error('مبلغ خارج از محدوده قابل محاسبه است.');
    }

    if (n < 0 && !allowNegative) {
      throw new Error('مبلغ نمی‌تواند منفی باشد.');
    }

    return n;
  }

  /**
   * Soft conversion used by legacy call sites.
   * Returns 0 for empty / invalid instead of throwing.
   * @param {unknown} value
   * @returns {number}
   */
  function moneyValue(value) {
    try {
      if (value === null || value === undefined || value === '') return 0;
      return parseMoney(value, { allowNegative: true });
    } catch {
      const n = Number(normalizeDigits(value));
      return Number.isFinite(n) ? Math.trunc(n) : 0;
    }
  }

  /**
   * Strict non-negative money parser (most common path).
   * @param {unknown} value
   * @returns {number}
   */
  function money(value) {
    return parseMoney(value, { allowNegative: false });
  }

  /**
   * Strict signed money parser (adjustments, reversals, journal corrections).
   * @param {unknown} value
   * @returns {number}
   */
  function signedMoney(value) {
    return parseMoney(value, { allowNegative: true });
  }

  /**
   * Safe addition of integer amounts. Returns null on overflow / invalid input.
   * @param {...unknown} values
   * @returns {number|null}
   */
  function safeAdd(...values) {
    let total = 0;
    for (const v of values) {
      if (v === null || v === undefined || v === '') return null;
      const n = Number(v);
      if (!Number.isSafeInteger(n)) return null;
      const next = total + n;
      if (!Number.isSafeInteger(next)) return null;
      total = next;
    }
    return total;
  }

  /**
   * Safe subtraction (a - b). Returns null on overflow / invalid.
   * @param {unknown} a
   * @param {unknown} b
   * @returns {number|null}
   */
  function safeSub(a, b) {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isSafeInteger(na) || !Number.isSafeInteger(nb)) return null;
    const result = na - nb;
    return Number.isSafeInteger(result) ? result : null;
  }

  /**
   * Sum an array of values; returns null if any value is invalid or sum overflows.
   * Non-negative only (legacy name kept for compatibility).
   * @param {unknown[]} values
   * @returns {number|null}
   */
  function safeIntegerSum(values) {
    if (!Array.isArray(values)) return null;
    let total = 0;
    for (const value of values) {
      if (value === null || value === undefined || value === '') return null;
      const n = Number(value);
      if (!Number.isSafeInteger(n) || n < 0) return null;
      const next = total + n;
      if (!Number.isSafeInteger(next)) return null;
      total = next;
    }
    return total;
  }

  /**
   * Signed sum (allows negatives). Returns null on invalid / overflow.
   * @param {unknown[]} values
   * @returns {number|null}
   */
  function safeSignedIntegerSum(values) {
    if (!Array.isArray(values)) return null;
    let total = 0;
    for (const value of values) {
      if (value === null || value === undefined) return null;
      const n = Number(value);
      if (!Number.isSafeInteger(n)) return null;
      const next = total + n;
      if (!Number.isSafeInteger(next)) return null;
      total = next;
    }
    return total;
  }

  /**
   * Multiply quantity × unit price with controlled rounding to integer Rial.
   * Quantity may have up to 3 decimal places (already validated elsewhere).
   * @param {number} quantity
   * @param {number} unitPrice  integer Rial
   * @returns {number} integer
   * @throws {Error}
   */
  function lineAmount(quantity, unitPrice) {
    const q = Number(quantity);
    const p = Number(unitPrice);
    if (!Number.isFinite(q) || q < 0) throw new Error('مقدار نامعتبر است.');
    if (!Number.isSafeInteger(p) || p < 0) throw new Error('قیمت واحد نامعتبر است.');

    // Round half-up to nearest Rial.
    const raw = q * p;
    const result = Math.round(raw);

    if (!Number.isSafeInteger(result)) {
      throw new Error('مبلغ ردیف خارج از محدوده عدد صحیح امن است.');
    }
    return result;
  }

  /**
   * Calculate tax / percentage amount with half-up rounding.
   * @param {number} base   integer
   * @param {number} rate   0–100
   * @returns {number} integer
   * @throws {Error}
   */
  function percentAmount(base, rate) {
    const b = Number(base);
    const r = Number(rate);
    if (!Number.isSafeInteger(b) || b < 0) throw new Error('پایه محاسبه نامعتبر است.');
    if (!Number.isFinite(r) || r < 0 || r > 100) throw new Error('نرخ باید بین ۰ تا ۱۰۰ باشد.');

    const result = Math.round((b * r) / 100);
    if (!Number.isSafeInteger(result)) {
      throw new Error('مبلغ درصد خارج از محدوده عدد صحیح امن است.');
    }
    return result;
  }

  /**
   * Format an integer amount for display (Persian digits + grouping).
   * @param {unknown} value
   * @param {{ currencyLabel?: string }} [options]
   * @returns {string}
   */
  function formatMoney(value, options = {}) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '—';
    const rounded = Math.round(n);
    const formatted = new Intl.NumberFormat('fa-IR', {
      maximumFractionDigits: 0,
      useGrouping: true,
    }).format(rounded);
    return options.currencyLabel ? `${formatted} ${options.currencyLabel}` : formatted;
  }

  /**
   * Assert that a value is a safe integer (useful in internal invariants).
   * @param {unknown} value
   * @param {string} [label]
   * @returns {number}
   * @throws {Error}
   */
  function assertSafeInteger(value, label = 'مبلغ') {
    const n = Number(value);
    if (!Number.isSafeInteger(n)) {
      throw new Error(`${label} خارج از محدوده عدد صحیح امن است.`);
    }
    return n;
  }

  // Public API
  const Money = {
    normalizeDigits,
    parseMoney,
    money,
    signedMoney,
    moneyValue,
    safeAdd,
    safeSub,
    safeIntegerSum,
    safeSignedIntegerSum,
    lineAmount,
    percentAmount,
    formatMoney,
    assertSafeInteger,
  };

  // UMD-style export for browser global + possible later bundler use.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Money;
  }
  global.HesabyarMoney = Money;

  // Convenience aliases that match existing call-site names.
  global.moneyValue = global.moneyValue || Money.moneyValue;
  global.safeIntegerSum = global.safeIntegerSum || Money.safeIntegerSum;
  global.safeSignedIntegerSum = global.safeSignedIntegerSum || Money.safeSignedIntegerSum;

})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
