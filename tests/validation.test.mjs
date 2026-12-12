import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import assert from 'node:assert/strict';
import test from 'node:test';
import {wordTestContext} from './helpers.mjs';

const {normalizeStand, wordText} = await wordTestContext();

test('Entwurfsgrenzen und Versionen', () => {
  for (const version of [0, -1, 1.1, 'abc', 4]) {
    assert.throws(() => normalizeStand({version, schritte: []}), /Version|version/);
  }
  assert.throws(() => normalizeStand({schritte:[[]]}), /Arbeitsschritt/);
  assert.throws(() => normalizeStand({schritte:Array(251).fill({})}), /250/);
  assert.equal(normalizeStand({schritte:[], updatedAt:1e90}).updatedAt, 0);
});

test('Word behält Unicode, Zeilenumbrüche und Tabs im XML', () => {
  assert.equal(wordText('Ä😀\t\n\u0001\ud800\ufffe'), 'Ä😀\t\n���');
});

test('Integrität des eingebetteten docx-Bundles gemäß vendor/README.md', async () => {
  const bundle = await readFile(new URL('../vendor/docx.iife.js', import.meta.url));
  assert.equal(createHash('sha256').update(bundle).digest('hex'),
    'ecef72931c98461fc327aa6e95867820aced5db4c3d971ac5ad38ccda21dd360');
});

test('Entwürfe akzeptieren keine externen Bildquellen', () => {
  const url = 'https://example.invalid/photo.png';
  assert.throws(() => normalizeStand({schritte:[{bildDataUrl:url}]}), /Bildformat/);
  assert.throws(() => normalizeStand({logoDataUrl:url,schritte:[]}), /logo/);
});
