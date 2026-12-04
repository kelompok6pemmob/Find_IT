import { Router } from 'express';
import { pool } from '../db.js';
import { authMiddleware } from '../middleware/auth.js';

const router = Router();
router.use(authMiddleware);

// GET /saved → daftar barang yang saya simpan
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.id_saved, s.created_at AS waktu_simpan,
              b.id_barang, b.judul, b.lokasi, b.status, b.tanggal_kejadian, b.created_at,
              b.id_user AS id_pengunggah, u.nama AS nama_pengunggah, k.nama_kategori,
              fb.foto_url AS foto_utama
       FROM saved_item s
       JOIN barang b   ON b.id_barang = s.id_barang
       JOIN \`user\` u ON u.id_user = b.id_user
       JOIN kategori k ON k.id_kategori = b.id_kategori
       LEFT JOIN foto_barang fb ON fb.id_barang = b.id_barang AND fb.is_utama = 1
       WHERE s.id_user = ? AND b.is_archived = 0
       ORDER BY s.created_at DESC`,
      [req.user.id_user]);
    res.json(rows);
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// GET /saved/check/:id_barang → status bookmark untuk satu barang
router.get('/check/:id_barang', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id_saved FROM saved_item WHERE id_user = ? AND id_barang = ?',
      [req.user.id_user, req.params.id_barang]);
    res.json({ saved: rows.length > 0 });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// POST /saved/:id_barang → simpan (idempoten, tidak duplikat)
router.post('/:id_barang', async (req, res) => {
  try {
    const [b] = await pool.query('SELECT id_barang FROM barang WHERE id_barang = ?', [req.params.id_barang]);
    if (!b.length) return res.status(404).json({ message: 'Laporan tidak ditemukan' });
    await pool.query(
      'INSERT INTO saved_item (id_user, id_barang) VALUES (?, ?) ON DUPLICATE KEY UPDATE id_saved = id_saved',
      [req.user.id_user, req.params.id_barang]);
    res.json({ message: 'Barang disimpan', saved: true });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

// DELETE /saved/:id_barang → hapus bookmark
router.delete('/:id_barang', async (req, res) => {
  try {
    const [r] = await pool.query(
      'DELETE FROM saved_item WHERE id_user = ? AND id_barang = ?',
      [req.user.id_user, req.params.id_barang]);
    res.json({ message: 'Bookmark dihapus', saved: false, dihapus: r.affectedRows });
  } catch (e) { res.status(500).json({ message: e.message }); }
});

export default router;