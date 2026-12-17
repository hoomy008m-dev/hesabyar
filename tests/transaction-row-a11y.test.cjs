'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');

// Every per-transaction action button must carry an accessible name that says which
// transaction it acts on; a bare "حذف" or "ویرایش" is ambiguous for screen-reader users.
for (const file of ['app-core.js', 'enhancements.js']) {
  for (const [attr, verb] of [['data-detail-tx', 'جزئیات'], ['data-edit-tx', 'ویرایش'], ['data-remove-tx', 'حذف']]) {
    test(file + ': ' + attr + ' button names its transaction', () => {
      const source = read(file);
      const tags = source.match(new RegExp('<button[^>]*' + attr + '=[^>]*>', 'g')) || [];
      assert.ok(tags.length >= 1, 'expected at least one ' + attr + ' button in ' + file);
      for (const tag of tags) {
        const label = /aria-label="([^"]*)"/.exec(tag);
        assert.ok(label, 'missing aria-label on ' + tag);
        assert.ok(label[1].includes(verb), 'label must start from the visible action: ' + label[1]);
        assert.match(label[1], /x\.note\|\|x\.category/, 'label must include the transaction title: ' + label[1]);
        assert.match(label[1], /isoToJalali/, 'label must include the transaction date: ' + label[1]);
      }
    });
  }
}
