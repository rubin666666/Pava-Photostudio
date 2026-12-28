const { promises: f, constants } = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { stat, copyMedia, fingerprint, dbPath, live } = require('./backup');

async function restore(snapshot) {
  if (!snapshot || process.argv.length !== 3) throw Error('Usage: node scripts/restore.js <snapshot-dir>');
  const media = path.join(live, 'media');
  for (const file of [media, dbPath, dbPath + '-wal', dbPath + '-shm', dbPath + '-journal']) {
    if (await stat(file)) throw Error('Refusing to overwrite ' + file);
  }
  const manifest = path.join(snapshot, 'manifest.json');
  const database = path.join(snapshot, 'bookings.db');
  if (!(await stat(manifest))?.isFile() || !(await stat(database))?.isFile()) throw Error('Invalid snapshot');
  const expected = JSON.parse(await f.readFile(manifest, 'utf8'));
  await f.mkdir(live, { recursive: true, mode: 0o700 });
  const stage = await f.mkdtemp(path.join(live, '.restore-'));
  const temp = path.join(stage, 'bookings.db');
  try {
    await f.copyFile(database, temp);
    await f.mkdir(path.join(stage, 'media'));
    await copyMedia(path.join(snapshot, 'media'), path.join(stage, 'media'));
    if (!isDeepStrictEqual(expected, await fingerprint(stage))) throw Error('Snapshot checksum mismatch');
    await f.mkdir(media, { mode: 0o700 });
    try {
      await copyMedia(path.join(stage, 'media'), media);
      await f.copyFile(temp, dbPath, constants.COPYFILE_EXCL);
    } catch (error) {
      await f.rm(media, { recursive: true, force: true });
      throw error;
    }
  } finally {
    await f.rm(stage, { recursive: true, force: true });
  }
  console.log('Restored:', dbPath);
}

restore(process.argv[2]).catch(err => {
  console.error('Restore failed:', err.message);
  process.exitCode = 1;
});
