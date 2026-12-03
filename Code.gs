/**
 * BACKEND APLIKASI OSIS LIMATA — SMP Negeri 5 Tangerang
 * Tempel seluruh isi file ini di Ekstensi > Apps Script pada Google Sheet.
 * Jalankan fungsi "setup" sekali, lalu Terapkan > Deployment baru > Aplikasi web
 * (Jalankan sebagai: Saya, Yang memiliki akses: Siapa saja).
 * Setelah kode diubah: Terapkan > Kelola deployment > Edit > Versi baru (URL tetap sama).
 */

// Kolom jejak (siapa & kapan) ditambahkan otomatis di akhir setiap tabel data
const JEJAK = ['inputOleh', 'inputPada', 'ubahOleh', 'ubahPada'];
const TABLES = {
  siswa:       ['id', 'nis', 'nama', 'jk', 'kelas'],
  kelas:       ['id', 'wali', 'nip', 'hp'],
  pelanggaran: ['id', 'tanggal', 'siswaId', 'nama', 'kelas', 'jenis', 'ket', 'petugas', 'dibuat', 'hapus'],
  terlambat:   ['id', 'tanggal', 'jam', 'siswaId', 'nama', 'kelas', 'alasan', 'petugas', 'dibuat', 'hapus'],
  prestasi:    ['id', 'tanggal', 'siswa', 'lomba', 'bidang', 'tingkat', 'juara', 'penyelenggara', 'foto', 'ucapan', 'petugas', 'dibuat', 'hapus'],
  pengurus:    ['id', 'siswaId', 'nama', 'kelas', 'jabatan', 'sekbid', 'hp', 'periode', 'hapus', 'foto'],
  proker:      ['id', 'sekbid', 'kegiatan', 'tujuan', 'sasaran', 'pj', 'mulai', 'selesai', 'tempat', 'rab', 'anggaran', 'sumber', 'status', 'setuju', 'realisasi', 'hasil', 'foto', 'petugas', 'dibuat', 'hapus'],
  kalender:    ['id', 'jenis', 'judul', 'mulai', 'selesai', 'ket', 'beres', 'petugas', 'dibuat', 'hapus'],
  config:      ['id', 'value']
};
// Tabel pengguna disimpan terpisah dan TIDAK pernah dikirim lengkap ke aplikasi (PIN disimpan sebagai sidik/hash)
const USERS = ['id', 'nama', 'peran', 'pinHash', 'aktif'];
// Tabel yang boleh diisi pengurus OSIS
const TABEL_PENGURUS = ['pelanggaran', 'terlambat', 'prestasi', 'proker', 'kalender'];
const TZ = 'Asia/Jakarta';

function kolom_(t) { return t === 'users' ? USERS.concat(JEJAK) : TABLES[t].concat(JEJAK); }

/** Jalankan sekali dari editor Apps Script. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).concat(['users']).forEach(function (name) { sheet_(name); });
  ss.getSheets().forEach(function (sh) { if (sh.getName() === 'Sheet1' && sh.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(sh); });
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PIN_PEMBINA')) props.setProperty('PIN_PEMBINA', '123456');
  if (!props.getProperty('PIN_PENGURUS')) props.setProperty('PIN_PENGURUS', '1111');
  folderFoto_();
  Logger.log('Setup selesai.');
}

function doGet(e) { return handle_(e.parameter || {}); }
function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'Data tidak valid' }); }
  return handle_(p);
}

function handle_(p) {
  try {
    const siapa = siapa_(p.user, p.pin);
    if (!siapa) return out_({ ok: false, error: 'PIN salah' });
    const role = siapa.peran;
    switch (p.action) {
      case 'login':
        return out_({ ok: true, role: role, nama: siapa.nama });
      case 'getAll': {
        const data = {};
        Object.keys(TABLES).forEach(function (t) { data[t] = baca_(t); });
        if (role === 'pembina') data.users = baca_('users').map(function (u) { delete u.pinHash; return u; });
        return out_({ ok: true, role: role, nama: siapa.nama, data: data, waktu: new Date().toISOString() });
      }
      case 'upsert': {
        cekIzin_(role, p.table);
        const n = withLock_(function () { return upsert_(p.table, p.rows || [], siapa.nama); });
        return out_({ ok: true, n: n });
      }
      case 'replaceTable': {
        if (role !== 'pembina') throw new Error('Hanya pembina');
        if (['siswa', 'kelas'].indexOf(p.table) < 0) throw new Error('Tabel tidak boleh diganti');
        withLock_(function () { ganti_(p.table, p.rows || [], siapa.nama); });
        return out_({ ok: true });
      }
      case 'simpanUser': {
        if (role !== 'pembina') throw new Error('Hanya pembina');
        const u = p.userData || {};
        if (!u.id || !String(u.nama || '').trim()) throw new Error('Nama pengguna wajib diisi');
        const ada = baca_('users').filter(function (x) { return x.id !== u.id && x.aktif !== '0' && norm_(x.nama) === norm_(u.nama); });
        if (ada.length) throw new Error('Nama pengguna sudah dipakai');
        const lama = baca_('users').filter(function (x) { return x.id === u.id; })[0];
        if (!lama && !u.pin) throw new Error('PIN wajib diisi untuk pengguna baru');
        if (u.pin && String(u.pin).length < 4) throw new Error('PIN minimal 4 angka');
        const row = { id: u.id, nama: String(u.nama).trim(), peran: u.peran === 'pembina' ? 'pembina' : 'pengurus',
          pinHash: u.pin ? hash_(u.id, u.pin) : (lama ? lama.pinHash : ''), aktif: u.aktif === '0' ? '0' : '1' };
        withLock_(function () { upsert_('users', [row], siapa.nama); });
        return out_({ ok: true });
      }
      case 'uploadFoto':
        return out_({ ok: true, url: simpanFoto_(p.nama, p.dataUrl) });
      case 'fotoBase64': {
        const blob = DriveApp.getFileById(String(p.id)).getBlob();
        return out_({ ok: true, dataUrl: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) });
      }
      case 'setPin': {
        if (role !== 'pembina') throw new Error('Hanya pembina');
        const props = PropertiesService.getScriptProperties();
        if (p.pembina) props.setProperty('PIN_PEMBINA', String(p.pembina));
        if (p.pengurus) props.setProperty('PIN_PENGURUS', String(p.pengurus));
        return out_({ ok: true });
      }
      default:
        throw new Error('Aksi tidak dikenal');
    }
  } catch (err) {
    return out_({ ok: false, error: String(err.message || err) });
  }
}

function norm_(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
function hash_(id, pin) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'osis-limata|' + id + '|' + String(pin));
  return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join('');
}

/** Menentukan siapa yang masuk: pengguna terdaftar (nama + PIN), atau PIN utama. */
function siapa_(user, pin) {
  pin = String(pin || '');
  if (!pin) return null;
  const nama = String(user || '').trim();
  const users = baca_('users').filter(function (u) { return u.aktif !== '0'; });
  const cocok = users.filter(function (u) { return norm_(u.nama) === norm_(nama) && u.pinHash === hash_(u.id, pin); })[0];
  if (cocok) return { nama: cocok.nama, peran: cocok.peran };
  const props = PropertiesService.getScriptProperties();
  if (pin === props.getProperty('PIN_PEMBINA')) return { nama: (nama || 'Pembina') + ' (PIN utama)', peran: 'pembina' };
  // PIN pengurus bersama hanya berlaku selama pembina belum membuat akun pengurus
  const adaPengurus = users.some(function (u) { return u.peran === 'pengurus'; });
  if (!adaPengurus && pin === props.getProperty('PIN_PENGURUS')) return { nama: (nama || 'Pengurus') + ' (PIN bersama)', peran: 'pengurus' };
  return null;
}

function cekIzin_(role, table) {
  if (!TABLES[table]) throw new Error('Tabel tidak dikenal');
  if (role === 'pengurus' && TABEL_PENGURUS.indexOf(table) < 0) throw new Error('Pengurus tidak boleh mengubah ' + table);
}

function sheet_(t) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const head = kolom_(t);
  let sh = ss.getSheetByName(t);
  if (!sh) sh = ss.insertSheet(t);
  const now = sh.getLastColumn() ? sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), head.length)).getDisplayValues()[0] : [];
  if (head.join('|') !== now.slice(0, head.length).join('|')) {
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@');
  }
  return sh;
}

function baca_(t) {
  const sh = sheet_(t);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const head = kolom_(t);
  const vals = sh.getRange(2, 1, last - 1, head.length).getDisplayValues();
  return vals.filter(function (r) { return r[0]; }).map(function (r) {
    const o = {};
    head.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}

function keBaris_(t, o) {
  return kolom_(t).map(function (h) {
    const v = o[h];
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  });
}

function waktu_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }

function upsert_(t, rows, oleh) {
  const sh = sheet_(t);
  const head = kolom_(t);
  const last = sh.getLastRow();
  const lama = last >= 2 ? sh.getRange(2, 1, last - 1, head.length).getDisplayValues() : [];
  const idx = {};
  lama.forEach(function (r, i) { if (r[0]) idx[r[0]] = { baris: i + 2, data: r }; });
  const iIn = head.indexOf('inputOleh');
  const now = waktu_();
  const baru = [];
  rows.forEach(function (o) {
    if (!o || !o.id) return;
    o = Object.assign({}, o);
    const ada = idx[o.id];
    if (ada && ada.baris > 0) {
      o.inputOleh = ada.data[iIn] || oleh; o.inputPada = ada.data[iIn + 1] || now;
      o.ubahOleh = oleh; o.ubahPada = now;
      sh.getRange(ada.baris, 1, 1, head.length).setValues([keBaris_(t, o)]);
    } else if (!ada) {
      o.inputOleh = oleh; o.inputPada = now; o.ubahOleh = ''; o.ubahPada = '';
      baru.push(keBaris_(t, o)); idx[o.id] = { baris: -1 };
    }
  });
  if (baru.length) sh.getRange(sh.getLastRow() + 1, 1, baru.length, head.length).setValues(baru);
  return rows.length;
}

function ganti_(t, rows, oleh) {
  const sh = sheet_(t);
  const head = kolom_(t);
  const last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, head.length).clearContent();
  const now = waktu_();
  if (rows.length) sh.getRange(2, 1, rows.length, head.length).setValues(rows.map(function (o) {
    return keBaris_(t, Object.assign({}, o, { inputOleh: oleh, inputPada: now, ubahOleh: '', ubahPada: '' }));
  }));
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function folderFoto_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FOLDER_FOTO');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder('Foto Prestasi OSIS');
  props.setProperty('FOLDER_FOTO', f.getId());
  return f;
}

function simpanFoto_(nama, dataUrl) {
  const m = String(dataUrl || '').match(/^data:(image\/\w+);base64,(.+)$/);
  if (!m) throw new Error('Foto tidak valid');
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], (nama || 'foto') + (m[1] === 'image/png' ? '.png' : '.jpg'));
  const file = folderFoto_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1600';
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Uji cepat dari editor: menampilkan jumlah baris tiap tabel di Log eksekusi. */
function uji() {
  const pin = PropertiesService.getScriptProperties().getProperty('PIN_PEMBINA');
  const r = JSON.parse(handle_({ action: 'getAll', pin: pin, user: 'Uji' }).getContent());
  Logger.log(JSON.stringify({ ok: r.ok, error: r.error, nama: r.nama, tabel: Object.keys(r.data || {}).map(function (k) { return k + ':' + r.data[k].length; }) }));
}
