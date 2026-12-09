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

  await run(`CREATE TABLE IF NOT EXISTS campus_identity (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL DEFAULT '',
    abbreviation TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS prodi_identity (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL DEFAULT '',
    degree TEXT NOT NULL DEFAULT '',
    faculty TEXT NOT NULL DEFAULT '',
    code TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    logo_url TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS lecturers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nip TEXT,
    name TEXT NOT NULL,
    gender TEXT NOT NULL DEFAULT '',
    nidn TEXT,
    nuptk TEXT,
    phone TEXT,
    email TEXT,
    status_code TEXT NOT NULL DEFAULT 'Aktif',
    status_description TEXT NOT NULL DEFAULT 'Aktif',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await run(`UPDATE lecturers SET
    status_code = CASE
      WHEN LOWER(TRIM(status_code)) = 'aktif' OR LOWER(TRIM(status_code)) = 'aa' THEN 'Aktif'
      ELSE 'Nonaktif'
    END,
    status_description = CASE
      WHEN LOWER(TRIM(status_code)) = 'aktif' OR LOWER(TRIM(status_code)) = 'aa' THEN 'Aktif'
      ELSE 'Nonaktif'
    END,
    updated_at = CURRENT_TIMESTAMP`);

  await run(`CREATE TABLE IF NOT EXISTS mahasiswa (
    nim TEXT PRIMARY KEY,
    name TEXT,
    data_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const studentCount = await get('SELECT COUNT(*) AS total FROM mahasiswa');
  if (studentCount.total === 0) {
    const seedStudents = [
      ['230101014','Nadia Putri Maharani','2023','Aktif','2005-04-12'],['230101029','Rizky Ramadhan Pratama','2023','Aktif','2004-11-23'],
      ['220101003','Anisa Nurul Hidayah','2022','Aktif','2004-09-08'],['220101017','Maya Sari Dewi','2022','Aktif','2004-06-14'],
      ['240101007','Zahra Khairunnisa','2024','Aktif','2006-01-15'],['210101018','Dedi Setiawan','2021','Aktif','2003-08-19']
    ];
    for (const [nim, nama, angkatan, status, tanggalLahir] of seedStudents) {
      await run('INSERT OR IGNORE INTO mahasiswa (nim, name, data_json) VALUES (?, ?, ?)', [nim, nama, JSON.stringify({ nim, nama, status, tanggalLahir, angkatan, sistemKuliah: 'Reguler', jenisPendaftaran: 'Peserta Didik Baru', jalurPendaftaran: 'Mandiri', gelombang: 'Gelombang 1', kurikulum: 'Kurikulum OBE 2024', kelasPerkuliahan: 'TI-A Pagi', ipk: 3.5, periodeMasuk: '2023/2024 Ganjil', periodeKeluar: 'Belum Lulus' })]);
    }
  }

  const seedBirthDates = {
    '230101014': '2005-04-12',
    '230101029': '2004-11-23',
    '220101003': '2004-09-08',
    '220101017': '2004-06-14',
    '240101007': '2006-01-15',
    '210101018': '2003-08-19'
  };
  for (const [nim, tanggalLahir] of Object.entries(seedBirthDates)) {
    const row = await get('SELECT data_json FROM mahasiswa WHERE nim = ?', [nim]);
    if (!row) continue;
    let data = {};
    try { data = JSON.parse(row.data_json || '{}'); } catch {}
    if (!String(data.tanggalLahir || '').trim()) {
      await run('UPDATE mahasiswa SET data_json=?, updated_at=CURRENT_TIMESTAMP WHERE nim=?', [JSON.stringify({ ...data, nim, tanggalLahir }), nim]);
    }
  }

  await run(`INSERT OR IGNORE INTO campus_identity (id, name, abbreviation, address, website, phone, email)
    VALUES (1, 'Universitas Pundak Prodi', 'UPP', '', '', '', '')`);
  await run(`INSERT OR IGNORE INTO prodi_identity (id, name, degree, faculty, code, address, phone, email, logo_url)
    VALUES (1, 'Teknik Informatika', 'S1', 'Fakultas Teknik', '', '', '', '', '')`);

  const count = await get('SELECT COUNT(*) AS total FROM accounts');
  const adminUsername = String(process.env.ADMIN_USERNAME || 'operator').trim().toLowerCase();
  const adminPassword = String(process.env.ADMIN_PASSWORD || '123456');

  if (count.total === 0) {
    const kaprodiHash = await bcrypt.hash('123456', 12);
    const stafHash = await bcrypt.hash(adminPassword, 12);
    await run(`INSERT INTO accounts (role, role_label, name, username, password_hash, position, initials, photo_url, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['kaprodi', 'Kaprodi', 'H. Udin Zaenudin', 'kaprodi', kaprodiHash, 'Ketua Program Studi', 'UZ', '', 'Sesi aktif']);
    await run(`INSERT INTO accounts (role, role_label, name, username, password_hash, position, initials, photo_url, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ['staf', 'Staf Prodi', 'Rian Hidayat, S.Kom.', adminUsername, stafHash, 'Staf Administrasi / Operator Prodi', 'RH', '', 'Aktif']);
  } else {
    await run("UPDATE accounts SET status = 'Aktif', updated_at = CURRENT_TIMESTAMP WHERE role = 'kaprodi' AND status = 'Tidak aktif'");
    await run("UPDATE accounts SET name = 'H. Udin Zaenudin', initials = 'UZ', updated_at = CURRENT_TIMESTAMP WHERE role = 'kaprodi' AND name = 'Dr. Hendra Wijaya, M.Kom.'");
    const operator = await get("SELECT * FROM accounts WHERE role = 'staf' ORDER BY id ASC LIMIT 1");
    if (operator) {
      const stafHash = await bcrypt.hash(adminPassword, 12);
      await run(`UPDATE accounts SET username = ?, password_hash = ?, status = CASE WHEN status = 'Sesi aktif' THEN 'Sesi aktif' ELSE 'Aktif' END, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [adminUsername, stafHash, operator.id]);
    }
  }
}

const QRCode = require('qrcode');

app.get('/api/portal-qr', async (req, res) => {
  try {
    const text = String(req.query.text || '').trim();
    if (!text) return res.status(400).json({ message: 'Teks QR wajib diisi.' });
    const png = await QRCode.toBuffer(text, { width: 264, margin: 2, color: { dark: '#043927', light: '#ffffff' } });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(png);
  } catch (error) {
    res.status(500).json({ message: 'Gagal membuat QR Code.', error: error.message });
  }
});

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

    await run("UPDATE accounts SET status = CASE WHEN status = 'Sesi aktif' AND id != ? THEN 'Aktif' ELSE status END, updated_at = CURRENT_TIMESTAMP", [account.id]);
    await run("UPDATE accounts SET status = 'Sesi aktif', updated_at = CURRENT_TIMESTAMP WHERE id = ?", [account.id]);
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
  const { name, username, position, roleLabel, photoUrl = null, password = '' } = req.body;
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
    const cleanPassword = String(password || '').trim();
    if (cleanPassword && cleanPassword.length < 6) {
      return res.status(400).json({ message: 'Kata sandi baru minimal 6 karakter.' });
    }
    const passwordHash = cleanPassword ? await bcrypt.hash(cleanPassword, 12) : null;
    await run(`UPDATE accounts SET role = ?, role_label = ?, name = ?, username = ?, position = ?, initials = ?, photo_url = ?, password_hash = COALESCE(?, password_hash), updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [role, roleLabel || current.role_label, cleanName, cleanUsername, cleanPosition, initials, typeof photoUrl === 'string' ? photoUrl : current.photo_url, passwordHash, id]);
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

const mahasiswaStatuses = ['Aktif', 'Nonaktif'];

app.get('/api/students', async (req, res) => {
  try {
    const rows = await all('SELECT nim, name, data_json FROM mahasiswa ORDER BY name ASC, nim ASC');
    const students = rows.map(row => {
      let data = {};
      try { data = JSON.parse(row.data_json || '{}'); } catch {}
      return { nim: row.nim, nama: row.name || data.nama || '', status: data.status || 'Aktif', ...data, nim: row.nim, nama: row.name || data.nama || '' };
    });
    res.json(students);
  } catch (error) {
    res.status(500).json({ message: 'Gagal memuat data mahasiswa.', error: error.message });
  }
});

app.post('/api/students', async (req, res) => {
  const nim = String(req.body.nim || '').trim();
  const nama = String(req.body.nama || '').trim();
  const status = String(req.body.status || 'Aktif').trim();
  if (!nim || !nama) return res.status(400).json({ message: 'NIM dan Nama wajib diisi.' });
  if (!mahasiswaStatuses.includes(status)) return res.status(400).json({ message: 'Status mahasiswa tidak valid.' });
  try {
    const existing = await get('SELECT nim FROM mahasiswa WHERE nim = ?', [nim]);
    if (existing) return res.status(409).json({ message: 'NIM tersebut sudah terdaftar.' });
    await run('INSERT INTO mahasiswa (nim, name, data_json) VALUES (?, ?, ?)', [nim, nama, JSON.stringify({ ...req.body, nim, nama, status })]);
    res.status(201).json({ nim, nama, status, ...req.body });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menambah mahasiswa.', error: error.message });
  }
});

app.put('/api/students/:nim', async (req, res) => {
  const nim = String(req.params.nim || '').trim();
  const nama = String(req.body.nama || '').trim();
  const status = String(req.body.status || 'Aktif').trim();
  if (!nama) return res.status(400).json({ message: 'Nama wajib diisi.' });
  if (!mahasiswaStatuses.includes(status)) return res.status(400).json({ message: 'Status mahasiswa tidak valid.' });
  try {
    const current = await get('SELECT nim FROM mahasiswa WHERE nim = ?', [nim]);
    if (!current) return res.status(404).json({ message: 'Mahasiswa tidak ditemukan.' });
    await run('UPDATE mahasiswa SET name=?, data_json=?, updated_at=CURRENT_TIMESTAMP WHERE nim=?', [nama, JSON.stringify({ ...req.body, nim, nama, status }), nim]);
    res.json({ nim, nama, status, ...req.body });
  } catch (error) {
    res.status(500).json({ message: 'Gagal memperbarui mahasiswa.', error: error.message });
  }
});

app.patch('/api/students/:nim/status', async (req, res) => {
  const nim = String(req.params.nim || '').trim();
  const status = String(req.body.status || '').trim();
  if (!mahasiswaStatuses.includes(status)) return res.status(400).json({ message: 'Status mahasiswa tidak valid.' });
  try {
    const row = await get('SELECT nim, name, data_json FROM mahasiswa WHERE nim = ?', [nim]);
    if (!row) return res.status(404).json({ message: 'Mahasiswa tidak ditemukan.' });
    let data = {};
    try { data = JSON.parse(row.data_json || '{}'); } catch {}
    data = { ...data, nim, nama: row.name, status };
    await run('UPDATE mahasiswa SET data_json=?, updated_at=CURRENT_TIMESTAMP WHERE nim=?', [JSON.stringify(data), nim]);
    res.json({ nim, nama: row.name, status });
  } catch (error) {
    res.status(500).json({ message: 'Gagal memperbarui status mahasiswa.', error: error.message });
  }
});

app.delete('/api/students/:nim', async (req, res) => {
  const nim = String(req.params.nim || '').trim();
  const current = await get('SELECT nim FROM mahasiswa WHERE nim = ?', [nim]);
  if (!current) return res.status(404).json({ message: 'Mahasiswa tidak ditemukan.' });
  await run('DELETE FROM mahasiswa WHERE nim=?', [nim]);
  res.json({ ok: true });
});

const lecturerStatusMap = {
  Aktif: 'Aktif',
  Nonaktif: 'Nonaktif'
};

function normalizeLecturerStatus(status) {
  const normalized = String(status || '').trim().toLowerCase();
  return normalized === 'aktif' || normalized === 'aa' ? 'Aktif' : 'Nonaktif';
}

app.get('/api/campus-identity', async (req, res) => {
  try {
    const row = await get('SELECT * FROM campus_identity WHERE id = 1');
    res.json(row || { name: '', abbreviation: '', address: '', website: '', phone: '', email: '' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal memuat identitas kampus.', error: error.message });
  }
});

app.put('/api/campus-identity', async (req, res) => {
  const allowed = ['name', 'abbreviation', 'address', 'website', 'phone', 'email'];
  const values = allowed.map(key => String(req.body[key] || '').trim());
  try {
    await run(`UPDATE campus_identity SET name=?, abbreviation=?, address=?, website=?, phone=?, email=?, updated_at=CURRENT_TIMESTAMP WHERE id=1`, values);
    const row = await get('SELECT * FROM campus_identity WHERE id = 1');
    res.json(row);
  } catch (error) {
    res.status(500).json({ message: 'Gagal menyimpan identitas kampus.', error: error.message });
  }
});

app.get('/api/prodi-identity', async (req, res) => {
  try {
    const row = await get('SELECT * FROM prodi_identity WHERE id = 1');
    res.json(row ? {
      name: row.name,
      degree: row.degree,
      faculty: row.faculty,
      code: row.code,
      address: row.address,
      phone: row.phone,
      email: row.email,
      logoUrl: row.logo_url || ''
    } : { name: '', degree: '', faculty: '', code: '', address: '', phone: '', email: '', logoUrl: '' });
  } catch (error) {
    res.status(500).json({ message: 'Gagal memuat identitas prodi.', error: error.message });
  }
});

app.put('/api/prodi-identity', async (req, res) => {
  const allowed = ['name', 'degree', 'faculty', 'code', 'address', 'phone', 'email', 'logoUrl'];
  const values = allowed.map(key => String(req.body[key] || '').trim());
  const logoUrl = values.pop();
  const [name, degree, faculty, code, address, phone, email] = values;
  try {
    await run(`UPDATE prodi_identity SET name=?, degree=?, faculty=?, code=?, address=?, phone=?, email=?, logo_url=?, updated_at=CURRENT_TIMESTAMP WHERE id=1`,
      [name, degree, faculty, code, address, phone, email, logoUrl]);
    const row = await get('SELECT * FROM prodi_identity WHERE id = 1');
    res.json({
      name: row.name,
      degree: row.degree,
      faculty: row.faculty,
      code: row.code,
      address: row.address,
      phone: row.phone,
      email: row.email,
      logoUrl: row.logo_url || ''
    });
  } catch (error) {
    res.status(500).json({ message: 'Gagal menyimpan identitas prodi.', error: error.message });
  }
});

app.get('/api/lecturers/statuses', (req, res) => res.json(lecturerStatusMap));

app.get('/api/lecturers', async (req, res) => {
  try {
    const rows = await all('SELECT * FROM lecturers ORDER BY name ASC, id ASC');
    res.json(rows.map(row => ({
      id: row.id,
      nip: row.nip || '',
      name: row.name,
      gender: row.gender || '',
      nidn: row.nidn || '',
      nuptk: row.nuptk || '',
      phone: row.phone || '',
      email: row.email || '',
      statusCode: row.status_code,
      statusDescription: row.status_description
    })));
  } catch (error) {
    res.status(500).json({ message: 'Gagal memuat data dosen.', error: error.message });
  }
});

function normalizeLecturer(body) {
  const statusCode = normalizeLecturerStatus(body.statusCode || body.status_code || body.status || 'Aktif');
  const name = String(body.name || '').trim();
  if (!name) throw new Error('Nama dosen wajib diisi.');
  return {
    nip: String(body.nip || '').trim(),
    name,
    gender: String(body.gender || body.lp || '').trim().toUpperCase(),
    nidn: String(body.nidn || '').trim(),
    nuptk: String(body.nuptk || '').trim(),
    phone: String(body.phone || '').trim(),
    email: String(body.email || '').trim(),
    statusCode,
    statusDescription: lecturerStatusMap[statusCode]
  };
}

app.post('/api/lecturers', async (req, res) => {
  try {
    const lecturer = normalizeLecturer(req.body);
    const result = await run(`INSERT INTO lecturers (nip, name, gender, nidn, nuptk, phone, email, status_code, status_description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [lecturer.nip, lecturer.name, lecturer.gender, lecturer.nidn, lecturer.nuptk, lecturer.phone, lecturer.email, lecturer.statusCode, lecturer.statusDescription]);
    const row = await get('SELECT * FROM lecturers WHERE id = ?', [result.id]);
    res.status(201).json({ id: row.id, ...lecturer });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

app.put('/api/lecturers/:id', async (req, res) => {
  try {
    const lecturer = normalizeLecturer(req.body);
    const id = Number(req.params.id);
    const current = await get('SELECT id FROM lecturers WHERE id = ?', [id]);
    if (!current) return res.status(404).json({ message: 'Data dosen tidak ditemukan.' });
    await run(`UPDATE lecturers SET nip=?, name=?, gender=?, nidn=?, nuptk=?, phone=?, email=?, status_code=?, status_description=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
      [lecturer.nip, lecturer.name, lecturer.gender, lecturer.nidn, lecturer.nuptk, lecturer.phone, lecturer.email, lecturer.statusCode, lecturer.statusDescription, id]);
    res.json({ id, ...lecturer });
  } catch (error) {
    res.status(error.message.includes('tidak valid') ? 400 : 400).json({ message: error.message });
  }
});

app.patch('/api/lecturers/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const statusCode = normalizeLecturerStatus(req.body.statusCode || req.body.status);
  if (!lecturerStatusMap[statusCode]) return res.status(400).json({ message: 'Kode status dosen tidak valid.' });
  const current = await get('SELECT id FROM lecturers WHERE id = ?', [id]);
  if (!current) return res.status(404).json({ message: 'Data dosen tidak ditemukan.' });
  await run('UPDATE lecturers SET status_code=?, status_description=?, updated_at=CURRENT_TIMESTAMP WHERE id=?', [statusCode, lecturerStatusMap[statusCode], id]);
  res.json({ id, statusCode, statusDescription: lecturerStatusMap[statusCode] });
});

app.delete('/api/lecturers/:id', async (req, res) => {
  const id = Number(req.params.id);
  const current = await get('SELECT id FROM lecturers WHERE id = ?', [id]);
  if (!current) return res.status(404).json({ message: 'Data dosen tidak ditemukan.' });
  await run('DELETE FROM lecturers WHERE id=?', [id]);
  res.json({ ok: true });
});

app.post('/api/lecturers/import', async (req, res) => {
  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  if (!rows.length) return res.status(400).json({ message: 'Tidak ada baris dosen untuk diimpor.' });

  let imported = 0;
  const errors = [];
  for (let index = 0; index < rows.length; index++) {
    try {
      const lecturer = normalizeLecturer(rows[index]);
      await run(`INSERT INTO lecturers (nip, name, gender, nidn, nuptk, phone, email, status_code, status_description)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [lecturer.nip, lecturer.name, lecturer.gender, lecturer.nidn, lecturer.nuptk, lecturer.phone, lecturer.email, lecturer.statusCode, lecturer.statusDescription]);
      imported++;
    } catch (error) {
      errors.push({ row: index + 2, message: error.message });
    }
  }
  res.json({ imported, rejected: errors.length, errors });
});

app.get('/api/app-state/:key', async (req, res) => {
  try {
    const row = await get('SELECT value FROM app_state WHERE key = ?', [req.params.key]);
    const value = row ? JSON.parse(row.value) : null;
    const allowedWorkflowKeys = ['ppl', 'kkn', 'ujikom', 'skripsiJudul', 'skripsiSempro', 'sidangAkhir'];
    const requestedKeys = String(req.query.keys || '').split(',').filter(key => allowedWorkflowKeys.includes(key));
    res.json(requestedKeys.length && value && typeof value === 'object'
      ? Object.fromEntries(requestedKeys.map(key => [key, value[key]]))
      : value);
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
