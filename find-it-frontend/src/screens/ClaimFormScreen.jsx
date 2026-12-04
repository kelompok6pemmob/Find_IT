import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Image, TextInput, TouchableOpacity,
  ScrollView, StatusBar, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import { submitKlaim, formatPhotoUrl } from '../services/finditService';
import { showCustomAlert } from '../context/AlertContext';
import { useTheme } from '../context/ThemeContext';
import { pickImageWithActionSheet } from '../utils/pickImage'; // BARU

const DEFAULT_CLAIM_ITEM = {
  id_barang: 1, judul: 'Wallet Hitam Pedro', lokasi: 'Perpustakaan UINSA',
  tanggal: '02 Mei 2025 • 14:30', status: 'Ditemukan',
  foto_url: 'https://images.unsplash.com/photo-1627123424574-724758594e93?q=80&w=200',
};

export default function ClaimFormScreen({ route, navigation }) {
  const { isDark, colors } = useTheme();
  const { item } = route.params || {};
  const activeItem = item || DEFAULT_CLAIM_ITEM;

  const [description, setDescription] = useState('');
  const [selectedProofImage, setSelectedProofImage] = useState(null);
  const [nomorJaminan, setNomorJaminan] = useState('');
  const [nomorError, setNomorError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // ============ VALIDASI NOMOR TELEPON (REVISI #4) ============
  // Konversi +62/62 di awal menjadi 0, hanya izinkan digit
  const formatNomorIndonesia = (raw) => {
    if (!raw) return '';
    let cleaned = raw.replace(/[^\d+]/g, ''); // hanya digit dan +
    // Normalisasi awalan internasional
    if (cleaned.startsWith('+62')) cleaned = '0' + cleaned.slice(3);
    else if (cleaned.startsWith('62') && cleaned.length > 5) cleaned = '0' + cleaned.slice(2);
    // Pastikan hanya digit tersisa setelah konversi
    cleaned = cleaned.replace(/\D/g, '');
    // Batasi maks 15 digit
    return cleaned.slice(0, 15);
  };

  // Deteksi anomali nomor Indonesia
  const validasiNomor = (nomor) => {
    if (!nomor) return 'Nomor telepon wajib diisi';
    if (nomor.length < 8) return 'Nomor terlalu pendek (minimal 8 digit)';
    if (nomor.length > 15) return 'Nomor terlalu panjang (maksimal 15 digit)';
    // Cek pola berulang (misal 08111111111)
    if (/^(\d)\1+$/.test(nomor)) return 'Pola nomor tidak valid (angka berulang)';
    // Cek 5 digit terakhir identik (misal 0812-33333)
    if (/(\d)\1{4,}$/.test(nomor)) return 'Pola nomor tidak valid (digit berulang)';
    // Awalan harus 0 (setelah konversi)
    if (!nomor.startsWith('0')) return 'Nomor harus diawali dengan 0';
    // Prefix operator valid di Indonesia (08xx, 02xx, dll)
    if (nomor.startsWith('0') && nomor.length >= 4) {
      const prefix2 = nomor.slice(0, 4);
      const validPrefixes = ['0811', '0812', '0813', '0814', '0815', '0816', '0817', '0818', '0819', '0821', '0822', '0823', '0838', '0852', '0853', '0855', '0856', '0857', '0858', '0877', '0878', '0879', '0881', '0882', '0883', '0884', '0885', '0886', '0887', '0888', '0889', '0895', '0896', '0897', '0898', '0899', '021', '022', '0231', '024', '0251', '0274', '031', '0341', '0361'];
      const isValid = validPrefixes.some((p) => nomor.startsWith(p));
      if (!isValid) return 'Awalan nomor tidak dikenali (cek kembali)';
    }
    return '';
  };

  const handleNomorChange = (raw) => {
    const formatted = formatNomorIndonesia(raw);
    setNomorJaminan(formatted);
    // Validasi real-time hanya jika sudah ada input
    if (formatted) {
      setNomorError(validasiNomor(formatted));
    } else {
      setNomorError('');
    }
  };

  // REVISI: pakai ActionSheet (Kamera / Galeri / Hapus)
  const handlePickProofImage = async () => {
    const asset = await pickImageWithActionSheet({
      title: 'Foto Bukti Kepemilikan',
      onDelete: selectedProofImage ? () => setSelectedProofImage(null) : null,
    });
    if (asset) setSelectedProofImage(asset);
  };

  const handleSubmitClaim = async () => {
    if (!description.trim()) {
      showCustomAlert({ title: 'Keterangan Wajib Diisi', message: 'Mohon tuliskan ciri khas barang atau alasan kepemilikan.', type: 'warning' });
      return;
    }
    // Validasi final nomor telepon
    const nomorErr = validasiNomor(nomorJaminan);
    if (nomorErr) {
      setNomorError(nomorErr);
      showCustomAlert({ title: 'Nomor Telepon Belum Valid', message: nomorErr, type: 'warning' });
      return;
    }

    try {
      setSubmitting(true);
      const formData = new FormData();
      formData.append('id_barang', String(activeItem.id_barang));
      formData.append('alasan_klaim', description.trim());
      formData.append('nomor_telepon_jaminan', nomorJaminan.trim()); // ✅ BUG FIX

      if (selectedProofImage && selectedProofImage.uri) {
        const fileUri = selectedProofImage.uri;
        const fileExtension = fileUri.split('.').pop()?.toLowerCase() || 'jpg';
        const mimeType = selectedProofImage.mimeType || `image/${fileExtension === 'jpg' ? 'jpeg' : fileExtension}`;
        const fileName = selectedProofImage.fileName || `bukti_${Date.now()}.${fileExtension}`;
        formData.append('bukti', {
          uri: Platform.OS === 'android' ? fileUri : fileUri.replace('file://', ''),
          name: fileName,
          type: mimeType,
        });
      }

      await submitKlaim(formData);
      showCustomAlert({
        title: 'Klaim Berhasil Dikirimkan!',
        message: 'Pengajuan klaimmu telah terkirim ke pelapor. Silakan koordinasi lebih lanjut melalui pesan chat.',
        type: 'success',
        buttons: [{ text: 'Buka Pesan Chat', style: 'default', onPress: () => navigation.navigate('MainTabs', { screen: 'ChatTab' }) }],
      });
    } catch (error) {
      const serverMessage = error?.response?.data?.message;
      if (serverMessage) {
        showCustomAlert({ title: 'Pengajuan Belum Berhasil', message: serverMessage, type: 'error' });
      } else {
        showCustomAlert({ title: 'Koneksi Server Terputus', message: 'Server tidak terjangkau.', type: 'warning' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const itemPhotoUrl = formatPhotoUrl(activeItem?.foto_url);
  const isFound = activeItem?.status === 'Ditemukan';

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={isDark ? colors.card : '#FFFFFF'} />
      <View style={[styles.header, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation?.goBack?.()}>
          <Ionicons name="arrow-back" size={20} color={isDark ? colors.text : '#0F172A'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isDark && { color: colors.text }]}>Ajukan Klaim Barang</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={[styles.itemCard, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Image source={{ uri: itemPhotoUrl || 'https://via.placeholder.com/150' }} style={styles.itemImage} />
            <View style={styles.itemInfo}>
              <Text style={styles.itemTag}>Barang yang diklaim</Text>
              <Text style={[styles.itemTitle, isDark && { color: colors.text }]}>{activeItem?.judul || 'Barang FindIt'}</Text>
              <Text style={styles.itemMeta}>{activeItem?.lokasi || 'UINSA'}</Text>
              <Text style={styles.itemMeta}>{activeItem?.tanggal || '-'}</Text>
            </View>
            <View style={[styles.foundBadge, !isFound && { backgroundColor: '#FEE2E2' }]}>
              <Text style={[styles.foundBadgeText, !isFound && { color: '#DC2626' }]}>{isFound ? 'FOUND' : 'LOST'}</Text>
            </View>
          </View>

          <View style={styles.formGroup}>
            <View style={styles.inputContainer}>
              <Text style={[styles.label, isDark && { color: colors.text }]}>
                Bukti Kepemilikan / Foto Barang <Text style={styles.asterisk}>*</Text>
              </Text>
              <Text style={styles.helperText}>Unggah KTM, KTP, atau ciri khas barang. Bisa dari kamera atau galeri.</Text>
              <TouchableOpacity style={styles.uploadCard} activeOpacity={0.7} onPress={handlePickProofImage}>
                {selectedProofImage ? (
                  <Image source={{ uri: selectedProofImage.uri }} style={styles.previewProofImage} />
                ) : (
                  <>
                    <View style={styles.uploadIconCircle}>
                      <Feather name="image" size={20} color="#10B981" />
                    </View>
                    <Text style={styles.uploadTitle}>Ketuk untuk Pilih Foto</Text>
                    <Text style={styles.uploadSubtitle}>Kamera / Galeri • PNG, JPG maks 5MB</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.label, isDark && { color: colors.text }]}>
                Penjelasan Kepemilikan <Text style={styles.asterisk}>*</Text>
              </Text>
              <Text style={styles.helperText}>Jelaskan ciri khas dan alasan mengapa barang ini milikmu.</Text>
              <TextInput
                style={[styles.textArea, isDark && { backgroundColor: colors.card, borderColor: colors.border, color: colors.text }]}
                placeholder="Contoh: KTM dengan NIM 090xxx, ada stiker GitHub di belakang..."
                placeholderTextColor="#94A3B8"
                multiline numberOfLines={4} textAlignVertical="top"
                value={description} onChangeText={setDescription}
              />
            </View>

            <View style={styles.infoBox}>
              <Ionicons name="shield-checkmark-outline" size={20} color="#047857" />
              <View style={{ flex: 1 }}>
                <Text style={styles.infoBoxTitle}>Klaim menunggu verifikasi pengunggah</Text>
                <Text style={styles.infoBoxText}>Pelapor akan memeriksa bukti sebelum menyetujui klaim.</Text>
              </View>
            </View>

            <View style={styles.inputContainer}>
              <Text style={[styles.label, isDark && { color: colors.text }]}>
                Nomor Telepon Jaminan <Text style={styles.asterisk}>*</Text>
              </Text>
              <TextInput
                style={[
                  styles.input,
                  isDark && { backgroundColor: colors.card, borderColor: nomorError ? '#EF4444' : colors.border, color: colors.text },
                  nomorError ? { borderColor: '#EF4444' } : null,
                ]}
                placeholder="081234567890 (tidak ditampilkan publik)"
                placeholderTextColor="#94A3B8"
                keyboardType="number-pad"
                maxLength={15}
                value={nomorJaminan}
                onChangeText={handleNomorChange}
              />
              <Text style={{ fontSize: 11, color: nomorError ? '#EF4444' : '#94A3B8', marginTop: 4 }}>
                {nomorError || 'Hanya disimpan sebagai jaminan klaim, tidak ditampilkan ke pengguna lain. Maksimal 15 digit.'}
              </Text>
            </View>

            <TouchableOpacity style={styles.submitButton} activeOpacity={0.85} onPress={handleSubmitClaim} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.submitButtonText}>Kirim Pengajuan Klaim</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52 },
  backButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  headerRightPlaceholder: { width: 36 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 32, paddingTop: 12 },
  itemCard: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', marginBottom: 20 },
  itemImage: { width: 64, height: 64, borderRadius: 12, marginRight: 12 },
  itemInfo: { flex: 1 },
  itemTag: { fontSize: 12, color: '#10B981', fontWeight: '600', marginBottom: 2 },
  itemTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 2 },
  itemMeta: { fontSize: 12, color: '#64748B' },
  foundBadge: { backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  foundBadgeText: { color: '#2563EB', fontSize: 10, fontWeight: '700' },
  formGroup: { gap: 18 },
  inputContainer: { gap: 4 },
  label: { fontSize: 14, fontWeight: '600', color: '#334155' },
  asterisk: { color: '#10B981' },
  helperText: { fontSize: 12, color: '#64748B', marginBottom: 4 },
  uploadCard: { borderWidth: 1.5, borderColor: '#CBD5E1', borderStyle: 'dashed', borderRadius: 16, paddingVertical: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', overflow: 'hidden' },
  previewProofImage: { width: '100%', height: 140, borderRadius: 12 },
  uploadIconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#D1FAE5', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  uploadTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A', marginBottom: 2 },
  uploadSubtitle: { fontSize: 11, color: '#94A3B8' },
  textArea: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, color: '#0F172A', backgroundColor: '#FFFFFF', height: 90 },
  infoBox: { flexDirection: 'row', backgroundColor: '#ECFDF5', borderRadius: 12, padding: 14, gap: 10, marginTop: 4 },
  infoBoxTitle: { fontSize: 13, fontWeight: '700', color: '#047857', marginBottom: 2 },
  infoBoxText: { fontSize: 12, color: '#047857', lineHeight: 16 },
  input: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, fontSize: 14, color: '#0F172A', backgroundColor: '#FFFFFF' },
  submitButton: { backgroundColor: '#10B981', paddingVertical: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  submitButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});