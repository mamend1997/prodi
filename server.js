const express = require('express');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');

const app = express();
const port = process.env.PORT || 5500;

const volumePath = process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.SQLITE_DIR || '';
const dbDirectory = process.env.SQLITE_DIR
  ? process.env.SQLITE_DIR
  : volumePath
    ? volumePath
    : path.join(__dirname, 'data');
fs.mkdirSync(dbDirectory, { recursive: true });

const dbPath = process.env.SQLITE_PATH || process.env.DATABASE_PATH || path.join(dbDirectory, 'pundakprodi.db');
const db = new sqlite3.Database(dbPath);

app.use(express.json({ limit: '10mb' }));
app.disable('x-powered-by');

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onResult(error) {
      if (error) reject(error);
      else resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (error, row) => error ? reject(error) : resolve(row));
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows || []));
  });
}

function publicAccount(row) {
  return {
    id: row.id,
    role: row.role,
    roleLabel: row.role_label,
    name: row.name,
    username: row.username,
    position: row.position,
    initials: row.initials,
    photoUrl: row.photo_url || '',
    status: row.status
  };
}

async function initializeDatabase() {
  await run(`CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    role TEXT NOT NULL,
    role_label TEXT NOT NULL,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    position TEXT NOT NULL,
    initials TEXT,
    photo_url TEXT,
    status TEXT NOT NULL DEFAULT 'Tidak aktif',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS app_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS mahasiswa (
    nim TEXT PRIMARY KEY,
    name TEXT,
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const count = await get('SELECT COUNT(*) AS total FROM accounts');
  const adminUsername = String(process.env.ADMIN_USERNAME || 'operator').trim().toLowerCase();
  const adminPassword = String(process.env.ADMIN_PASSWORD || '123456');

  if (count.total === 0) {
    const kaprodiHash = await bcrypt.hash('123456', 12);
    const stafHash = await bcrypt.hash(adminPassword, 12);
    await run(`INSERT INTO accounts (role, role_label, name, username, password_hash, position, initials, photo_url, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['kaprodi', 'Kaprodi', 'Dr. Hendra Wijaya, M.Kom.', 'kaprodi', kaprodiHash, 'Ketua Program Studi', 'HW', '', 'Sesi aktif']);
    await run(`INSERT INTO accounts (role, role_label, name, username, password_hash, position, initials, photo_url, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['staf', 'Staf Prodi', 'Rian Hidayat, S.Kom.', adminUsername, stafHash, 'Staf Administrasi / Operator Prodi', 'RH', '', 'Aktif']);
  } else {
    const operator = await get("SELECT * FROM accounts WHERE role = 'staf' ORDER BY id ASC LIMIT 1");
    if (operator) {
      const stafHash = await bcrypt.hash(adminPassword, 12);
      await run(`UPDATE accounts SET username = ?, password_hash = ?, status = CASE WHEN status = 'Sesi aktif' THEN 'Sesi aktif' ELSE 'Aktif' END, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [adminUsername, stafHash, operator.id]);
    }
  }
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, database: 'sqlite', path: dbPath });
});

app.post('/api/auth/login', async (req, res) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  if (!username || !password) return res.status(400).json({ message: 'Username dan kata sandi wajib diisi.' });

  try {
    const account = await get('SELECT * FROM accounts WHERE lower(username) = ?', [username]);
    if (!account || account.status === 'Tidak aktif' || !(await bcrypt.compare(password, account.password_hash))) {
      return res.status(401).json({ message: 'Username atau kata sandi tidak sesuai.' });
    }

    await run("UPDATE accounts SET status = CASE WHEN id = ? THEN 'Sesi aktif' ELSE 'Tidak aktif' END, updated_at = CURRENT_TIMESTAMP", [account.id]);
    const active = await get('SELECT * FROM accounts WHERE id = ?', [account.id]);
    res.json(publicAccount(active));
  } catch (error) {
    res.status(500).json({ message: 'Gagal masuk.', error: error.message });
  }
});

app.post('/api/auth/logout', async (req, res) => {
  const id = Number(req.body.id);
  if (!id) return res.status(400).json({ message: 'ID sesi wajib diisi.' });
  try {
    await run("UPDATE accounts SET status = 'Aktif', updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'Sesi aktif'", [id]);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ message: 'Gagal keluar.', error: error.message });
  }
});

app.get('/api/accounts', async (req, res) => {
  try {
    const rows = await all('SELECT * FROM accounts ORDER BY id ASC');
    res.json(rows.map(publicAccount));
  } catch (error) {
    res.status(500).json({ message: 'Gagal memuat akun.', error: error.message });
  }
});

app.post('/api/accounts', async (req, res) => {
  const { name, username, password, position, roleLabel = 'Dosen' } = req.body;
  const cleanName = String(name || '').trim();
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanPosition = String(position || '').trim();
  const cleanPassword = String(password || '');

  if (!cleanName || !cleanUsername || !cleanPosition || cleanPassword.length < 6) {
    return res.status(400).json({ message: 'Nama, username, jabatan, dan kata sandi minimal 6 karakter wajib diisi.' });
  }

  try {
    const existing = await get('SELECT id FROM accounts WHERE lower(username) = ?', [cleanUsername]);
    if (existing) return res.status(409).json({ message: 'Username sudah digunakan akun lain.' });

    const role = roleLabel === 'Kaprodi' ? 'kaprodi' : roleLabel === 'Staf Prodi' ? 'staf' : 'dosen';
    const initials = cleanName.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    const passwordHash = await bcrypt.hash(cleanPassword, 12);
    const result = await run(`INSERT INTO accounts (role, role_label, name, username, password_hash, position, initials, photo_url, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, '', 'Tidak aktif')`, [role, roleLabel, cleanName, cleanUsername, passwordHash, cleanPosition, initials]);
    const account = await get('SELECT * FROM accounts WHERE id = ?', [result.id]);
    res.status(201).json(publicAccount(account));
  } catch (error) {
    res.status(500).json({ message: 'Gagal menambah akun.', error: error.message });
  }
});

app.put('/api/accounts/:id', async (req, res) => {
  const id = Number(req.params.id);
  const { name, username, position, roleLabel, photoUrl = null } = req.body;
  const cleanName = String(name || '').trim();
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanPosition = String(position || '').trim();

  if (!cleanName || !cleanUsername || !cleanPosition) {
    return res.status(400).json({ message: 'Nama, username, dan jabatan wajib diisi.' });
  }

  try {
    const existing = await get('SELECT id FROM accounts WHERE lower(username) = ? AND id != ?', [cleanUsername, id]);
    if (existing) return res.status(409).json({ message: 'Username sudah digunakan akun lain.' });

    const current = await get('SELECT * FROM accounts WHERE id = ?', [id]);
    if (!current) return res.status(404).json({ message: 'Akun tidak ditemukan.' });

    const role = roleLabel === 'Kaprodi' ? 'kaprodi' : roleLabel === 'Staf Prodi' ? 'staf' : 'dosen';
    const initials = cleanName.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    await run(`UPDATE accounts SET role = ?, role_label = ?, name = ?, username = ?, position = ?, initials = ?, photo_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [role, roleLabel || current.role_label, cleanName, cleanUsername, cleanPosition, initials, typeof photoUrl === 'string' ? photoUrl : current.photo_url, id]);
    const account = await get('SELECT * FROM accounts WHERE id = ?', [id]);
    res.json(publicAccount(account));
  } catch (error) {
    res.status(500).json({ message: 'Gagal memperbarui akun.', error: error.message });
  }
});

app.patch('/api/accounts/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const account = await get('SELECT * FROM accounts WHERE id = ?', [id]);
  if (!account) return res.status(404).json({ message: 'Akun tidak ditemukan.' });
  if (account.status === 'Sesi aktif') return res.status(409).json({ message: 'Akun yang sedang digunakan tidak dapat dinonaktifkan.' });

  const nextStatus = account.status === 'Aktif' ? 'Tidak aktif' : 'Aktif';
  await run('UPDATE accounts SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [nextStatus, id]);
  res.json(publicAccount(await get('SELECT * FROM accounts WHERE id = ?', [id])));
});

app.put('/api/accounts/:id/password', async (req, res) => {
  const id = Number(req.params.id);
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword || newPassword.length < 6) {
    return res.status(400).json({ message: 'Kata sandi lama dan kata sandi baru minimal 6 karakter wajib diisi.' });
  }

  const account = await get('SELECT * FROM accounts WHERE id = ?', [id]);
  if (!account) return res.status(404).json({ message: 'Akun tidak ditemukan.' });
  if (!(await bcrypt.compare(oldPassword, account.password_hash))) {
    return res.status(401).json({ message: 'Kata sandi lama tidak sesuai.' });
  }
  if (oldPassword === newPassword) return res.status(400).json({ message: 'Kata sandi baru harus berbeda.' });

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await run('UPDATE accounts SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [passwordHash, id]);
  res.json({ ok: true });
});

app.delete('/api/accounts/:id', async (req, res) => {
  const id = Number(req.params.id);
  const account = await get('SELECT * FROM accounts WHERE id = ?', [id]);
  if (!account) return res.status(404).json({ message: 'Akun tidak ditemukan.' });
  if (account.status === 'Sesi aktif') return res.status(409).json({ message: 'Akun yang sedang digunakan tidak dapat dihapus.' });
  await run('DELETE FROM accounts WHERE id = ?', [id]);
  res.json({ ok: true });
});

app.get('/api/app-state/:key', async (req, res) => {
  try {
    const row = await get('SELECT value FROM app_state WHERE key = ?', [req.params.key]);
    res.json(row ? JSON.parse(row.value) : null);
  } catch (error) {
    res.status(500).json({ message: 'Gagal memuat state.', error: error.message });
  }
});

app.put('/api/app-state/:key', async (req, res) => {
  try {
    await run(`INSERT INTO app_state (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`, [req.params.key, JSON.stringify(req.body)]);
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menyimpan state.', error: error.message });
  }
});

app.use(express.static(__dirname, { extensions: ['html'] }));
app.use((req, res) => {
  if (req.accepts('html')) res.sendFile(path.join(__dirname, 'index.html'));
  else res.status(404).json({ message: 'Not found' });
});

initializeDatabase()
  .then(() => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`PundakProdi listening on port ${port}`);
      console.log(`SQLite database: ${dbPath}`);
    });
  })
  .catch(error => {
    console.error('Database initialization failed:', error);
    process.exit(1);
  });
