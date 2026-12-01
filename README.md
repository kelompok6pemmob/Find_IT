# FindIt UINSA 🔍🎒

Aplikasi lost & found kampus UIN Sunan Ampel Surabaya. Mahasiswa dapat melaporkan barang hilang/ditemukan, mengajukan klaim kepemilikan, berchat antar pengguna, dan menerima notifikasi push secara real-time.

Dibangun oleh **Kelompok 6 — Pemrograman Mobile**.

---

## 🧱 Tech Stack

### Frontend (`find-it-frontend/`)
- React Native + **Expo SDK 58** (development build via EAS)
- React Navigation (Native Stack + Bottom Tabs)
- Axios + AsyncStorage
- expo-notifications → Expo Push API → **FCM V1**
- expo-image-picker, expo-location

### Backend (`find-it-backend/`)
- Node.js + Express (ESM)
- MySQL (`mysql2/promise`)
- JWT (`jsonwebtoken`) + `bcryptjs`
- Multer (upload foto ke `/uploads`)

---

## 📁 Struktur Repository

```
Find_IT/
├── aset/                # Aset dokumentasi (screenshot, diagram, logo)
├── find-it-backend/     # REST API Express + MySQL
└── find-it-frontend/    # Aplikasi React Native (Expo)
```

---

## ⚙️ Setup Backend

1. Pastikan **Node.js ≥ 18** dan **MySQL/XAMPP** aktif.
2. Buat database `find_it`, lalu import skema (`find_it.sql`).
3. Buat file `.env` di folder backend:
   ```env
   PORT=3000
   JWT_SECRET=ganti_dengan_secret_acak
   JWT_EXPIRES=7d
   DB_HOST=127.0.0.1
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=find_it
   ```
4. Install & jalankan:
   ```bash
   npm install
   npm run dev
   ```

### Migrasi database (WAJIB jika memakai database lama)

Jalankan sekali di phpMyAdmin/MySQL client:

```sql
-- 1) Arsip laporan
ALTER TABLE barang
  ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN archived_at DATETIME NULL,
  ADD COLUMN archive_reason VARCHAR(100) NULL;
CREATE INDEX idx_barang_archived ON barang(is_archived, id_user);

-- 2) Hapus chat per-user (soft-hide)
ALTER TABLE room_chat
  ADD COLUMN hidden_by_user1 TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN hidden_by_user2 TINYINT(1) NOT NULL DEFAULT 0;

-- 3) Normalisasi URL foto lama menjadi relative path
UPDATE foto_barang SET foto_url = CONCAT('/uploads/', SUBSTRING_INDEX(foto_url, '/uploads/', -1))
WHERE foto_url LIKE '%/uploads/%';
UPDATE `user` SET foto_profil = CONCAT('/uploads/', SUBSTRING_INDEX(foto_profil, '/uploads/', -1))
WHERE foto_profil IS NOT NULL AND foto_profil LIKE '%/uploads/%';
UPDATE pesan SET attachment_url = CONCAT('/uploads/', SUBSTRING_INDEX(attachment_url, '/uploads/', -1))
WHERE attachment_url IS NOT NULL AND attachment_url LIKE '%/uploads/%';

-- 4) Bersihkan token push basi
UPDATE user_device SET is_active = 0;
```

> Jika import skema terbaru dari awal, migrasi no. 3 & 4 tidak diperlukan.

---

## 📱 Setup Frontend

1. Install dependency:
   ```bash
   npm install
   ```
2. Sesuaikan IP backend di `src/services/api.js`:
   ```js
   export const BASE_URL = 'http://IP-LAPTOP-ANDa:3000';
   ```
3. Jalankan Metro:
   ```bash
   npx expo start
   ```
4. **Push notification, kamera, dan GPS wajib pakai development build** (bukan Expo Go):
   ```bash
   eas build --profile development --platform android
   ```
   Install APK-nya di HP, lalu scan QR dari `npx expo start --dev-client`.
5. Kredensial push FCM V1 sudah ter-upload di akun EAS project `findit-uinsa` (jangan dihapus).

> Tips Windows: jalankan project dari folder di luar OneDrive dan gunakan
> `$env:NODE_OPTIONS="--max-old-space-size=8192"` jika Metro pernah crash heap memory.

---

## ✨ Fitur Utama

- 🔐 Login/register email + profil akademik UINSA (fakultas/prodi)
- 📦 Laporan kehilangan/penemuan: multi-foto, GPS, tanggal kejadian, kategori
- 🔎 Feed dengan search, filter status & kategori
- 🤝 Klaim kepemilikan: tinjau, terima/tolak, nomor jaminan terbuka setelah diterima
- 💬 Chat per-laporan (teks & gambar), read receipt (✓ / ✓✓ / ✓✓ biru), hapus chat per-user
- 🔔 Push notification real-time + deep-link (chat → room, klaim → tinjau)
- 🔢 Badge unread pada tab Chat & lonceng notifikasi
- ✏️ Edit & hapus laporan; laporan selesai masuk **Arsip** (tidak hilang permanen)
- 🌗 Dark mode / light mode

---

## 🔐 Catatan Keamanan

- `.env`, `node_modules/`, `.expo/`, `uploads/`, dan service-account key **tidak ikut** di Git (sudah di `.gitignore`).
- URL foto disimpan sebagai **relative path** (`/uploads/...`) agar aplikasi tetap bekerja walau IP server berubah.
- Satu token push hanya aktif untuk satu akun: logout melepaskan perangkat dari notifikasi.

---

## 👥 Tim

Kelompok 6 — Pemrograman Mobile, UIN Sunan Ampel Surabaya.