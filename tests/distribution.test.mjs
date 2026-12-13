import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { verifyAssets } from '../scripts/build.mjs';

const html = '<!doctype html><title>Prüfung</title>';
async function fixture(t) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'aa-release-'));
  t.after(() => fs.rm(temp, {recursive:true, force:true}));
  const dist = path.join(temp,'dist');
  await fs.mkdir(dist);
  return {temp, dist};
}

test('Prüfung nach dem Build verlangt beide HTML-Dateien und exakte Bytes', async t => {
  const {dist} = await fixture(t);
  await verifyAssets(dist);
  await fs.writeFile(path.join(dist,'index.html'),html);
  await assert.rejects(verifyAssets(dist,html), {code:'ENOENT'});
  const preview = path.join(dist,'vorschau.html');
  await fs.writeFile(preview,html);
  await verifyAssets(dist,html);
  await fs.writeFile(preview,html.replace('Prüfung','PrüfUng'));
  await assert.rejects(verifyAssets(dist,html), /weicht vom Quellcode ab/);
});

test('Vorabprüfung verweigert zusätzliche Dateien und Ordner ohne Löschung', async t => {
  const {dist} = await fixture(t);
  for (const name of ['test_Entwurf.json','.env','test.docx','test.pdf']) {
    const file = path.join(dist,name);
    await fs.writeFile(file,'synthetisch');
    await assert.rejects(verifyAssets(dist), /Unerwartete Dateien/);
    assert.equal(await fs.readFile(file,'utf8'),'synthetisch');
    await fs.unlink(file);
  }
  await fs.mkdir(path.join(dist,'private'));
  await assert.rejects(verifyAssets(dist), /Unerwartete Dateien/);
});

test('Verknüpfungen dürfen den Auslieferungsordner nicht umleiten', async t => {
  const {dist,temp} = await fixture(t);
  const target = path.join(temp,'test.json');
  await fs.writeFile(target,'synthetisch');
  const file = path.join(dist,'index.html');
  await fs.link(target,file);
  await assert.rejects(verifyAssets(dist), /Verknüpfung/);
  await fs.unlink(file);
  await fs.symlink(target,file);
  await assert.rejects(verifyAssets(dist), /Verknüpfung/);
  const alias = path.join(temp,'alias');
  await fs.symlink(dist,alias,'dir');
  await assert.rejects(verifyAssets(alias), /reguläres Verzeichnis/);
});
