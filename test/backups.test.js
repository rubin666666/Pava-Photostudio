const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { promisify } = require('node:util');
const sqlite3 = require('sqlite3');

test('snapshot includes WAL and media, verifies integrity and never overwrites live files', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pava-test-'));
  const source = path.join(root, 'live', 'studio.db');
  const media = path.join(root, 'live', 'media');
  const target = path.join(root, 'new', 'target.db');
  const backups = path.join(root, 'copies');
  fs.mkdirSync(media, { recursive: true });
  fs.writeFileSync(path.join(media, 'image.webp'), 'sample');
  const db = new sqlite3.Database(source);
  t.after(async () => {
    await promisify(db.close.bind(db))();
    fs.rmSync(root, { recursive: true, force: true });
  });
  await promisify(db.exec.bind(db))(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE media (file TEXT PRIMARY KEY);
    INSERT INTO media VALUES ('image.webp');
  `);
  function run(script, dbPath, args = [], error = null) {
    const result = spawnSync(process.execPath, [path.join(__dirname, '../scripts', script), ...args], {
      encoding: 'utf8',
      env: { ...process.env, DB_PATH: dbPath, BACKUP_DIR: backups, BACKUP_KEEP: '1' },
    });
    assert.equal(result.status, error ? 1 : 0, result.stderr);
    if (error) assert.match(result.stderr, error);
    return result.stdout.trim();
  }
  const first = run('backup.js', source);
  const snapshot = run('backup.js', source);
  assert.equal(fs.existsSync(first), false);
  run('restore.js', source, [snapshot], /Refusing/);
  fs.mkdirSync(path.dirname(target));
  fs.writeFileSync(target + '-wal', 'old');
  run('restore.js', target, [snapshot], /Refusing/);
  fs.unlinkSync(target + '-wal');
  const image = path.join(snapshot, 'media', 'image.webp');
  fs.writeFileSync(image, 'damaged');
  run('restore.js', target, [snapshot], /checksum/);
  assert.deepEqual(fs.readdirSync(path.dirname(target)), []);
  fs.writeFileSync(image, 'sample');
  run('restore.js', target, [snapshot]);
  assert.equal(fs.readFileSync(path.join(root, 'new/media/image.webp'), 'utf8'), 'sample');
  const restored = new sqlite3.Database(target, sqlite3.OPEN_READONLY);
  const rows = await promisify(restored.all.bind(restored))('SELECT file FROM media');
  await promisify(restored.close.bind(restored))();
  assert.deepEqual(rows, [{ file: 'image.webp' }]);
  fs.unlinkSync(path.join(media, 'image.webp'));
  run('backup.js', source, [], /Missing media/);
  assert.deepEqual(fs.readdirSync(backups), [path.basename(snapshot)]);
});
