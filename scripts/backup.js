const fs = require('node:fs');
const { promises: f } = fs;
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { promisify } = require('node:util');
const sqlite3 = require('sqlite3');

const project = path.resolve(__dirname, '..');
const dbPath = path.resolve(process.env.DB_PATH || path.join(project, 'data', 'bookings.db'));
const live = path.dirname(dbPath);
const snapshotPattern = /^pava-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[a-f0-9]{8}$/;

async function stat(file) {
  try { return await f.lstat(file); }
  catch (err) { if (err.code !== 'ENOENT') throw err; }
}

async function query(file, sql, params = []) {
  if (!(await stat(file))?.isFile()) throw Error('Missing or invalid SQLite file');
  const db = await new Promise((resolve, reject) => {
    const connection = new sqlite3.Database(file, sqlite3.OPEN_READONLY,
      err => err ? reject(err) : resolve(connection));
  });
  try {
    db.configure('busyTimeout', 10000);
    return await promisify(db.all.bind(db))(sql, params);
  } finally {
    await promisify(db.close.bind(db))();
  }
}

async function copyMedia(source, target, optional = false) {
  const folder = await stat(source);
  if (!folder && optional) return;
  if (!folder?.isDirectory()) throw Error('Invalid media directory');
  for (const entry of await f.readdir(source, { withFileTypes: true })) {
    if (!entry.isFile()) throw Error('Expected regular media files only');
    await f.copyFile(path.join(source, entry.name), path.join(target, entry.name), fs.constants.COPYFILE_EXCL);
  }
}

async function fingerprint(dir) {
  const database = path.join(dir, 'bookings.db');
  const result = await query(database, 'PRAGMA integrity_check');
  if (result.length !== 1 || result[0].integrity_check !== 'ok') throw Error('SQLite integrity check failed');
  const media = new Set((await f.readdir(path.join(dir, 'media'))).sort());
  const refs = await query(database, 'SELECT file FROM media');
  if (refs.some(row => !media.has(row.file))) throw Error('Missing media referenced by database');
  const files = ['bookings.db', ...Array.from(media, name => 'media/' + name)];
  const hashes = {};
  for (const file of files) {
    const hash = createHash('sha256');
    for await (const chunk of fs.createReadStream(path.join(dir, file))) hash.update(chunk);
    hashes[file] = hash.digest('hex');
  }
  return { format: 'pava-v1', hashes };
}

function inside(parent, child) {
  const rel = path.relative(parent, child);
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}

async function backup() {
  const keep = Number(process.env.BACKUP_KEEP ?? 7);
  if (!Number.isSafeInteger(keep) || keep < 1) throw Error('BACKUP_KEEP must be a positive integer');
  const data = await f.realpath(live);
  const root = path.resolve(process.env.BACKUP_DIR || path.join(project, 'backups'));
  await f.mkdir(root, { recursive: true, mode: 0o700 });
  const dest = await f.realpath(root);
  if (inside(dest, data) || inside(path.join(data, 'media'), dest) || inside(path.join(project, 'public'), dest)) {
    throw Error('Unsafe BACKUP_DIR');
  }
  const name = 'pava-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8);
  const snapshot = path.join(dest, name);
  const stage = await f.mkdtemp(path.join(dest, '.partial-'));
  try {
    await query(dbPath, 'VACUUM INTO ?', [path.join(stage, 'bookings.db')]);
    await f.mkdir(path.join(stage, 'media'));
    await copyMedia(path.join(live, 'media'), path.join(stage, 'media'), true);
    await f.writeFile(path.join(stage, 'manifest.json'), JSON.stringify(await fingerprint(stage)));
    await f.rename(stage, snapshot);
  } catch (error) {
    await f.rm(stage, { recursive: true, force: true });
    throw error;
  }
  const older = [];
  for (const entry of await f.readdir(dest, { withFileTypes: true })) {
    if (!entry.isDirectory() || !snapshotPattern.test(entry.name) || entry.name >= name) continue;
    const dir = path.join(dest, entry.name);
    const marker = path.join(dir, 'manifest.json');
    if ((await stat(marker))?.isFile() && JSON.parse(await f.readFile(marker, 'utf8')).format === 'pava-v1') {
      older.push(dir);
    }
  }
  for (const dir of older.sort().slice(0, Math.max(0, older.length + 1 - keep))) {
    await f.rm(dir, { recursive: true });
  }
  return snapshot;
}

if (require.main === module) {
  backup().then(console.log).catch(err => {
    console.error('Backup failed:', err.message);
    process.exitCode = 1;
  });
}
module.exports = { stat, copyMedia, fingerprint, dbPath, live };
