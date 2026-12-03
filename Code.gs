/**
 * BACKEND APLIKASI OSIS LIMATA — SMP Negeri 5 Tangerang
 * Tempel seluruh isi file ini di Extensions > Apps Script pada Google Sheet.
 * Lalu jalankan fungsi "setup" sekali, kemudian Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone).
 */

const TABLES = {
  siswa:       ['id', 'nis', 'nama', 'jk', 'kelas'],
  kelas:       ['id', 'wali', 'nip', 'hp'],
  pelanggaran: ['id', 'tanggal', 'siswaId', 'nama', 'kelas', 'jenis', 'ket', 'petugas', 'dibuat', 'hapus'],
  terlambat:   ['id', 'tanggal', 'jam', 'siswaId', 'nama', 'kelas', 'alasan', 'petugas', 'dibuat', 'hapus'],
  prestasi:    ['id', 'tanggal', 'siswa', 'lomba', 'bidang', 'tingkat', 'juara', 'penyelenggara', 'foto', 'ucapan', 'petugas', 'dibuat', 'hapus'],
  pengurus:    ['id', 'siswaId', 'nama', 'kelas', 'jabatan', 'sekbid', 'hp', 'periode', 'hapus', 'foto'],
  proker:      ['id', 'sekbid', 'kegiatan', 'tujuan', 'sasaran', 'pj', 'mulai', 'selesai', 'tempat', 'rab', 'anggaran', 'sumber', 'status', 'setuju', 'realisasi', 'hasil', 'foto', 'petugas', 'dibuat', 'hapus'],
  config:      ['id', 'value']
};
// Tabel yang boleh diisi pengurus OSIS
const TABEL_PENGURUS = ['pelanggaran', 'terlambat', 'prestasi', 'proker'];

/** Jalankan sekali dari editor Apps Script. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLES).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, TABLES[name].length).setValues([TABLES[name]]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A:Z').setNumberFormat('@'); // simpan semua sebagai teks
  });
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('PIN_PEMBINA')) props.setProperty('PIN_PEMBINA', '123456');
  if (!props.getProperty('PIN_PENGURUS')) props.setProperty('PIN_PENGURUS', '1111');
  folderFoto_();
  Logger.log('Setup selesai. PIN awal pembina 123456, pengurus 1111 (ubah di menu Pengaturan aplikasi).');
}

function doGet(e) { return handle_(e.parameter || {}); }
function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'Data tidak valid' }); }
  return handle_(p);
}

function handle_(p) {
  try {
    const role = roleDari_(p.pin);
    if (!role) return out_({ ok: false, error: 'PIN salah' });
    switch (p.action) {
      case 'login':
        return out_({ ok: true, role: role });
      case 'getAll': {
        const data = {};
        Object.keys(TABLES).forEach(function (t) { data[t] = baca_(t); });
        return out_({ ok: true, role: role, data: data, waktu: new Date().toISOString() });
      }
      case 'upsert': {
        cekIzin_(role, p.table);
        const n = withLock_(function () { return upsert_(p.table, p.rows || []); });
        return out_({ ok: true, n: n });
      }
      case 'replaceTable': {
        if (role !== 'pembina') throw new Error('Hanya pembina');
        if (['siswa', 'kelas'].indexOf(p.table) < 0) throw new Error('Tabel tidak boleh diganti');
        withLock_(function () { ganti_(p.table, p.rows || []); });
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

function roleDari_(pin) {
  const props = PropertiesService.getScriptProperties();
  pin = String(pin || '');
  if (!pin) return null;
  if (pin === props.getProperty('PIN_PEMBINA')) return 'pembina';
  if (pin === props.getProperty('PIN_PENGURUS')) return 'pengurus';
  return null;
}

function cekIzin_(role, table) {
  if (!TABLES[table]) throw new Error('Tabel tidak dikenal');
  if (role === 'pengurus' && TABEL_PENGURUS.indexOf(table) < 0) throw new Error('Pengurus tidak boleh mengubah ' + table);
}

function sheet_(t) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(t);
  if (!sh) {
    sh = ss.insertSheet(t);
    sh.getRange(1, 1, 1, TABLES[t].length).setValues([TABLES[t]]);
    sh.getRange('A:Z').setNumberFormat('@');
  }
  return sh;
}

function baca_(t) {
  const sh = sheet_(t);
  const last = sh.getLastRow();
  if (last < 2) return [];
  const head = TABLES[t];
  const vals = sh.getRange(2, 1, last - 1, head.length).getDisplayValues();
  return vals.filter(function (r) { return r[0]; }).map(function (r) {
    const o = {};
    head.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}

function keBaris_(t, o) {
  return TABLES[t].map(function (h) {
    const v = o[h];
    if (v === undefined || v === null) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  });
}

function upsert_(t, rows) {
  const sh = sheet_(t);
  const head = TABLES[t];
  const last = sh.getLastRow();
  const ids = last >= 2 ? sh.getRange(2, 1, last - 1, 1).getDisplayValues().map(function (r) { return r[0]; }) : [];
  const idx = {};
  ids.forEach(function (id, i) { idx[id] = i + 2; });
  const baru = [];
  rows.forEach(function (o) {
    if (!o || !o.id) return;
    const baris = keBaris_(t, o);
    if (idx[o.id]) sh.getRange(idx[o.id], 1, 1, head.length).setValues([baris]);
    else { baru.push(baris); idx[o.id] = -1; }
  });
  if (baru.length) sh.getRange(sh.getLastRow() + 1, 1, baru.length, head.length).setValues(baru);
  return rows.length;
}

function ganti_(t, rows) {
  const sh = sheet_(t);
  const head = TABLES[t];
  const last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, head.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, head.length).setValues(rows.map(function (o) { return keBaris_(t, o); }));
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
  const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], (nama || 'foto') + '.jpg');
  const file = folderFoto_().createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1600';
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
