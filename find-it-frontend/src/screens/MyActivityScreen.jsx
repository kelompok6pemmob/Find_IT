import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, Image, TouchableOpacity, ScrollView, TextInput,
  StatusBar, ActivityIndicator, RefreshControl, Modal, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getBarangSaya, getKlaimSaya, getKlaimMasuk, getBarangArsip, getKategori,
  archiveBarang, updateBarang, getBarangDetail,
  formatPhotoUrl, formatKejadianDate, getWaktuUpload, getPostUploadTimes,
} from '../services/finditService';
import { showCustomAlert } from '../context/AlertContext';
import { useTheme } from '../context/ThemeContext';

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '';
  if (dateStr.includes('•') || dateStr.includes('yang lalu') || dateStr.includes('Kemarin') || dateStr.includes('Hari ini')) return dateStr;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} • ${hours}:${mins}`;
  } catch {
    return dateStr;
  }
};

export default function MyActivityScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const [isClaimAccordionOpen, setIsClaimAccordionOpen] = useState(true);
  const [activeClaimTab, setActiveClaimTab] = useState('SUBMITTED');

  const [myPosts, setMyPosts] = useState([]);
  const [submittedClaims, setSubmittedClaims] = useState([]);
  const [incomingClaims, setIncomingClaims] = useState([]);
  const [archivedPosts, setArchivedPosts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadMeta, setUploadMeta] = useState({});

  const [editingPost, setEditingPost] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editFotoList, setEditFotoList] = useState([]);
  const [kategoriList, setKategoriList] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const fetchActivityData = async () => {
    try {
      const [postsData, claimsData, incomingData, metaData, arsipData, katData] = await Promise.all([
        getBarangSaya().catch(() => null),
        getKlaimSaya().catch(() => null),
        getKlaimMasuk().catch(() => null),
        getPostUploadTimes().catch(() => ({})),
        getBarangArsip().catch(() => []),
        getKategori().catch(() => []),
      ]);
      if (metaData) setUploadMeta(metaData);
      if (Array.isArray(postsData)) setMyPosts(postsData);
      if (Array.isArray(claimsData)) setSubmittedClaims(claimsData);
      if (Array.isArray(incomingData)) setIncomingClaims(incomingData);
      if (Array.isArray(arsipData)) setArchivedPosts(arsipData);
      if (Array.isArray(katData)) setKategoriList(katData);
    } catch (error) {
      console.log('Activity data error:', error?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', fetchActivityData);
    fetchActivityData();
    return unsubscribe;
  }, [navigation]);

  const onRefresh = () => { setRefreshing(true); fetchActivityData(); };

  const handleOpenEditModal = async (item) => {
    try {
      const detail = await getBarangDetail(item.id_barang);
      setEditingPost(item);
      setEditForm({
        judul: item.judul,
        deskripsi: item.deskripsi || '',
        id_kategori: item.id_kategori,
        lokasi: item.lokasi,
        latitude: item.latitude || '',
        longitude: item.longitude || '',
        tanggal_kejadian: (item.tanggal_kejadian || '').split('T')[0],
      });
      const fotoList = (detail.foto || []).map(f => ({
        id_foto: f.id_foto,
        foto_url: f.foto_url,
        is_new: false,
        is_deleted: false,
      }));
      setEditFotoList(fotoList);
    } catch (e) {
      showCustomAlert({ title: 'Gagal Memuat Detail', message: e.message, type: 'error' });
    }
  };

  const handleAddFoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets?.[0]) {
      const newFoto = {
        id_foto: `new_${Date.now()}`,
        foto_url: result.assets[0].uri,
        is_new: true,
        is_deleted: false,
        asset: result.assets[0],
      };
      setEditFotoList(prev => [...prev, newFoto]);
    }
  };

  const handleRemoveFoto = (id_foto) => {
    setEditFotoList(prev => prev.map(f => f.id_foto === id_foto ? { ...f, is_deleted: true } : f));
  };

  const handleSaveEdit = async () => {
    if (!editForm.judul || !editForm.id_kategori || !editForm.lokasi || !editForm.tanggal_kejadian) {
      showCustomAlert({ title: 'Form Belum Lengkap', message: 'judul, kategori, lokasi, tanggal wajib diisi', type: 'warning' });
      return;
    }

    setSavingEdit(true);
    try {
      const formData = new FormData();
      formData.append('judul', editForm.judul);
      formData.append('deskripsi', editForm.deskripsi || '');
      formData.append('id_kategori', editForm.id_kategori);
      formData.append('lokasi', editForm.lokasi);
      formData.append('latitude', editForm.latitude || '');
      formData.append('longitude', editForm.longitude || '');
      formData.append('tanggal_kejadian', editForm.tanggal_kejadian);

      const hapusIds = editFotoList.filter(f => f.is_deleted && !f.is_new).map(f => f.id_foto);
      hapusIds.forEach(id => formData.append('hapus_foto_ids[]', id));

      const newFotos = editFotoList.filter(f => f.is_new && !f.is_deleted);
      newFotos.forEach((f, idx) => {
        formData.append('foto_new', {
          uri: Platform.OS === 'android' ? f.asset.uri : f.asset.uri.replace('file://', ''),
          name: f.asset.fileName || `foto_${Date.now()}_${idx}.jpg`,
          type: f.asset.mimeType || 'image/jpeg',
        });
      });

      await updateBarang(editingPost.id_barang, formData);
      
      setMyPosts(prev => prev.map(p => p.id_barang === editingPost.id_barang ? {
        ...p,
        judul: editForm.judul,
        deskripsi: editForm.deskripsi,
        id_kategori: editForm.id_kategori,
        lokasi: editForm.lokasi,
        latitude: editForm.latitude,
        longitude: editForm.longitude,
        tanggal_kejadian: editForm.tanggal_kejadian,
      } : p));

      setEditingPost(null);
      showCustomAlert({ title: 'Berhasil', message: 'Laporan berhasil diperbarui', type: 'success' });
    } catch (error) {
      showCustomAlert({ title: 'Gagal Memperbarui', message: error?.response?.data?.message || error.message, type: 'error' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleArchive = (id_barang, judul) => {
    showCustomAlert({
      title: 'Arsipkan Laporan?',
      message: `Laporan "${judul}" akan dipindahkan ke Arsip dan tidak muncul lagi di daftar ini.`,
      type: 'warning',
      buttons: [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Ya, Arsipkan', style: 'destructive',
          onPress: async () => {
            setArchiving(true);
            try {
              await archiveBarang(id_barang, 'dihapus_pemilik');
              setMyPosts(prev => prev.filter(p => p.id_barang !== id_barang));
              showCustomAlert({ title: 'Berhasil', message: 'Laporan dipindahkan ke Arsip', type: 'success' });
              fetchActivityData();
            } catch (err) {
              showCustomAlert({ title: 'Gagal Mengarsipkan', message: err?.response?.data?.message || err.message, type: 'error' });
            } finally {
              setArchiving(false);
            }
          },
        },
      ],
    });
  };

  const getPostStatusBadge = (status) => {
    if (status === 'Dikembalikan') return { label: 'DIKEMBALIKAN', badgeStyle: styles.typeReturned, textStyle: styles.typeTextReturned, eventLabel: 'Dikembalikan' };
    if (status === 'Ditemukan') return { label: 'FOUND', badgeStyle: styles.typeFound, textStyle: styles.typeTextFound, eventLabel: 'Ditemukan' };
    return { label: 'LOST', badgeStyle: styles.typeLost, textStyle: styles.typeTextLost, eventLabel: 'Kehilangan' };
  };

  const getStepIndex = (statusKlaim) => {
    switch (statusKlaim) {
      case 'Pending': case 'Menunggu': return 0; // baru diajukan, hanya Diajukan aktif
      case 'Ditolak': return 1;                  // ditolak di tahap Verifikasi
      case 'Diterima': case 'Disetujui': return 2; // masuk tahap Serah terima
      case 'Selesai': return 3;                  // semua tahap selesai
      default: return 0;
    }
  };

  const getClaimStageBadge = (statusKlaim) => {
    if (statusKlaim === 'Ditolak') return { label: 'Ditolak', bg: '#FEE2E2', fg: '#DC2626' };
    if (statusKlaim === 'Selesai') return { label: 'Selesai', bg: '#D1FAE5', fg: '#047857' };
    if (statusKlaim === 'Diterima' || statusKlaim === 'Disetujui') return { label: 'Serah terima', bg: '#FEF3C7', fg: '#D97706' };
    return { label: 'Verifikasi', bg: '#FEF3C7', fg: '#D97706' };
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

    return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={isDark ? colors.card : '#FFFFFF'} />

      <View style={[styles.header, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={[styles.backButton, isDark && { backgroundColor: '#334155' }]} onPress={() => navigation?.goBack?.()}>
          <Ionicons name="arrow-back" size={20} color={isDark ? colors.text : '#0F172A'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isDark && { color: colors.text }]}>Aktivitas Saya</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionTitle, isDark && { color: colors.text }]}>Postingan Saya</Text>
            <Text style={[styles.sectionSubtitle, isDark && { color: colors.textSecondary }]}>Riwayat postingan barang yang kamu buat</Text>
          </View>
          <View style={[styles.countBadge, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.countBadgeText, isDark && { color: colors.text }]}>{myPosts.length}</Text>
          </View>
        </View>

        <View style={styles.postsList}>
          {myPosts.length === 0 ? (
            <Text style={[styles.emptyText, isDark && { color: colors.textSecondary }]}>Belum ada postingan barang.</Text>
          ) : (
            myPosts.map((item) => {
              const postStatus = getPostStatusBadge(item.status);
              const photoUrl = formatPhotoUrl(item.foto_utama || item.foto_url);

              return (
                <View key={item.id_barang} style={[styles.postCard, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Image source={{ uri: photoUrl || 'https://via.placeholder.com/150' }} style={styles.postImage} />
                  <View style={styles.postDetails}>
                    <View style={styles.titleRow}>
                      <Text style={[styles.postTitle, isDark && { color: colors.text }]} numberOfLines={1}>{item.judul}</Text>
                      <View style={[styles.typeBadge, postStatus.badgeStyle]}>
                        <Text style={[styles.typeText, postStatus.textStyle]}>{postStatus.label}</Text>
                      </View>
                    </View>
                    <View style={styles.postMetaColumn}>
                      <View style={styles.metaLine}>
                        <Ionicons name="location-outline" size={13} color="#64748B" />
                        <Text style={[styles.postMetaText, isDark && { color: colors.textSecondary }]} numberOfLines={1}>{item.lokasi}</Text>
                      </View>
                      <View style={styles.metaLine}>
                        <Ionicons name="calendar-outline" size={13} color="#10B981" />
                        <Text style={[styles.eventDateText, isDark && { color: colors.textSecondary }]} numberOfLines={1}>
                          {postStatus.eventLabel}: {formatKejadianDate(item.tanggal_kejadian || item.tanggal)}
                        </Text>
                      </View>
                      <View style={styles.metaLine}>
                        <Ionicons name="time-outline" size={12} color="#94A3B8" />
                        <Text style={styles.postUploadTimeText} numberOfLines={1}>Diposting {getWaktuUpload(item, uploadMeta)}</Text>
                      </View>
                    </View>
                    <View style={styles.postFooter}>
                      <View style={[
                        styles.statusPillBadge,
                        item.status === 'Dikembalikan' ? styles.statusPillDone : item.status === 'Ditemukan' ? styles.statusPillFound : styles.statusPillLost,
                      ]}>
                        <Text style={[
                          styles.statusPillText,
                          item.status === 'Dikembalikan' ? styles.statusPillTextDone : item.status === 'Ditemukan' ? styles.statusPillTextFound : styles.statusPillTextLost,
                        ]}>
                          {item.status === 'Dikembalikan' ? 'Selesai' : item.status}
                        </Text>
                      </View>
                      <TouchableOpacity style={styles.linkDetailRow} onPress={() => navigation.navigate('DetailItem', { id_barang: item.id_barang })}>
                        <Text style={styles.linkDetailText}>Detail</Text>
                        <Feather name="chevron-right" size={14} color="#10B981" />
                      </TouchableOpacity>
                    </View>
                  </View>
                  <View style={styles.postActionsColumn}>
                    <TouchableOpacity style={styles.editButton} onPress={() => handleOpenEditModal(item)}>
                      <Feather name="edit-3" size={16} color="#047857" />
                    </TouchableOpacity>
                    {item.status === 'Hilang' && (
                      <TouchableOpacity style={styles.deleteButton} onPress={() => handleArchive(item.id_barang, item.judul)} disabled={archiving}>
                        <Feather name="trash-2" size={16} color="#EF4444" />
                      </TouchableOpacity>
                    )}
                    {item.status === 'Dikembalikan' && (
                      <TouchableOpacity style={styles.archiveButton} onPress={() => handleArchive(item.id_barang, item.judul)} disabled={archiving}>
                        <Ionicons name="archive-outline" size={16} color="#6B7280" />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })
          )}
        </View>

        <TouchableOpacity
          style={[styles.arsipSection, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => navigation.navigate('Arsip')}
        >
          <View style={styles.arsipLeft}>
            <Ionicons name="archive-outline" size={24} color="#6B7280" />
            <View>
              <Text style={[styles.arsipTitle, isDark && { color: colors.text }]}>Arsip</Text>
              <Text style={[styles.arsipSubtitle, isDark && { color: colors.textSecondary }]}>Laporan yang sudah diarsipkan</Text>
            </View>
          </View>
          <View style={styles.arsipRight}>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{archivedPosts.length}</Text>
            </View>
            <Feather name="chevron-right" size={20} color="#6B7280" />
          </View>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.accordionHeader, isDark && { backgroundColor: colors.card, borderColor: colors.border }]} onPress={() => setIsClaimAccordionOpen(!isClaimAccordionOpen)}>
          <Text style={[styles.accordionTitle, isDark && { color: colors.text }]}>Aktivitas Klaim</Text>
          <Feather name={isClaimAccordionOpen ? 'chevron-up' : 'chevron-down'} size={22} color={isDark ? colors.text : '#0F172A'} />
        </TouchableOpacity>

        {isClaimAccordionOpen && (
          <View style={styles.claimSectionContent}>
            <TouchableOpacity
              style={[styles.tabOptionCard, activeClaimTab === 'SUBMITTED' && styles.tabOptionActive, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => setActiveClaimTab('SUBMITTED')}
            >
              <View style={styles.tabOptionLeft}>
                <View style={[styles.radioCircle, activeClaimTab === 'SUBMITTED' && styles.radioCircleActive]}>
                  {activeClaimTab === 'SUBMITTED' && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                </View>
                <Text style={[styles.tabOptionTitle, isDark && { color: colors.text }]}>Klaim Yang Saya Ajukan</Text>
              </View>
              <View style={styles.tabCountPill}>
                <Text style={styles.tabCountText}>{submittedClaims.length}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabOptionCard, activeClaimTab === 'ACTION' && styles.tabOptionActive, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => setActiveClaimTab('ACTION')}
            >
              <View style={styles.tabOptionLeft}>
                <View style={[styles.radioCircle, activeClaimTab === 'ACTION' && styles.radioCircleActive]}>
                  {activeClaimTab === 'ACTION' && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                </View>
                <Text style={[styles.tabOptionTitle, isDark && { color: colors.text }]}>Klaim Masuk Butuh Tindakan</Text>
              </View>
              <View style={styles.tabCountPill}>
                <Text style={styles.tabCountText}>{incomingClaims.length}</Text>
              </View>
            </TouchableOpacity>

            {activeClaimTab === 'SUBMITTED' && (
              <View style={styles.claimsSubmittedContainer}>
                <View style={styles.subHeader}>
                  <View>
                    <Text style={[styles.subTitle, isDark && { color: colors.text }]}>Klaim Diajukan</Text>
                    <Text style={[styles.subDescription, isDark && { color: colors.textSecondary }]}>Pengajuan kamu pada postingan penemu</Text>
                  </View>
                  <View style={styles.countBadge}>
                    <Text style={styles.countBadgeText}>{submittedClaims.length}</Text>
                  </View>
                </View>
                {submittedClaims.length === 0 ? (
                  <Text style={[styles.emptyText, isDark && { color: colors.textSecondary }]}>Belum ada pengajuan klaim.</Text>
                ) : (
                  submittedClaims.map((item) => {
                    const stepIndex = getStepIndex(item.status_klaim);
                    const isRejected = item.status_klaim === 'Ditolak';
                    const stageBadge = getClaimStageBadge(item.status_klaim);
                    const photoUrl = formatPhotoUrl(item.foto_utama || item.foto_url);
                    const namaPenemu = item.nama_pengunggah || item.nama_penemu || 'Pengguna';
                    return (
                      <TouchableOpacity
                        key={item.id_klaim}
                        style={[styles.claimCard, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
                        onPress={() => {
                          navigation.navigate('DirectChat', {
                            id_barang: item.id_barang, id_penerima: item.id_pengunggah,
                            nama_penerima: namaPenemu,
                            item: { id_barang: item.id_barang, judul: item.judul, lokasi: item.lokasi, status: item.status_barang, foto_utama: item.foto_utama, nama_pengunggah: namaPenemu },
                            role: 'claimer',
                            claimStatus: item.status_klaim === 'Diterima' || item.status_klaim === 'Disetujui' ? 'approved' : 'submitted',
                          });
                        }}
                      >
                        <View style={styles.claimCardHeader}>
                          <Image source={{ uri: photoUrl || 'https://via.placeholder.com/150' }} style={styles.claimImage} />
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.claimTitle, isDark && { color: colors.text }]} numberOfLines={1}>{item.judul}</Text>
                            <Text style={[styles.claimMeta, isDark && { color: colors.textSecondary }]}>Penemu: {namaPenemu}</Text>
                          </View>
                          <View style={[styles.statusBadgePill, { backgroundColor: stageBadge.bg }]}>
                            <Text style={[styles.statusBadgeText, { color: stageBadge.fg }]}>{stageBadge.label}</Text>
                          </View>
                        </View>
                        <View style={styles.stepperContainer}>
                          <View style={styles.stepperTrack}>
                            {/* Tahap 1: Diajukan (hijau bila sudah diajukan) */}
                            <View style={[styles.stepBar, styles.stepBarActive]} />
                            {/* Tahap 2: Verifikasi (hijau aktif / merah bila ditolak / abu bila belum) */}
                            <View style={[
                              styles.stepBar,
                              isRejected ? styles.stepBarRejected : (stepIndex >= 1 ? styles.stepBarActive : null),
                            ]} />
                            {/* Tahap 3: Serah terima */}
                            <View style={[styles.stepBar, stepIndex >= 2 && styles.stepBarActive]} />
                            {/* Tahap 4: Selesai */}
                            <View style={[styles.stepBar, stepIndex >= 3 && styles.stepBarActive]} />
                          </View>
                          <View style={styles.stepLabelsRow}>
                            <Text style={styles.stepLabelActive}>Diajukan</Text>
                            <Text style={
                              isRejected ? styles.stepLabelRejected :
                              stepIndex >= 1 ? styles.stepLabelActive : styles.stepLabelInactive
                            }>Verifikasi</Text>
                            <Text style={stepIndex >= 2 ? styles.stepLabelActive : styles.stepLabelInactive}>Serah terima</Text>
                            <Text style={stepIndex >= 3 ? styles.stepLabelActive : styles.stepLabelInactive}>Selesai</Text>
                          </View>
                          {stepIndex === 2 && (
                            <View style={styles.buktiIndicatorRow}>
                              <Ionicons
                                name={item.bukti_serah_terima ? 'checkmark-circle' : 'time-outline'}
                                size={12}
                                color={item.bukti_serah_terima ? '#047857' : '#D97706'}
                              />
                              <Text style={[
                                styles.buktiIndicatorText,
                                item.bukti_serah_terima ? { color: '#047857' } : { color: '#D97706' },
                              ]}>
                                {item.bukti_serah_terima
                                  ? 'Bukti diunggah • Menunggu pemilik menyelesaikan'
                                  : 'Menunggu bukti serah terima'}
                              </Text>
                            </View>
                          )}
                          {isRejected && (
                            <Text style={styles.stepRejectedNote}>Klaim ditolak pada tahap verifikasi</Text>
                          )}
                        </View>
                        <Text style={[styles.claimNoteText, isDark && { color: colors.textSecondary }]} numberOfLines={2}>{item.alasan_klaim}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', marginTop: 8, gap: 4 }}>
                          <Text style={{ fontSize: 12, color: '#10B981', fontWeight: '600' }}>Buka Percakapan</Text>
                          <Feather name="chevron-right" size={14} color="#10B981" />
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}

            {activeClaimTab === 'ACTION' && (
              <View style={styles.claimsActionContainer}>
                <View style={styles.subHeaderAction}>
                  <Text style={[styles.subTitle, isDark && { color: colors.text }]}>{incomingClaims.length} klaim masuk butuh verifikasi</Text>
                  <Text style={[styles.subDescription, isDark && { color: colors.textSecondary }]}>Periksa identitas dan foto bukti pengklaim.</Text>
                </View>
                {incomingClaims.length === 0 ? (
                  <Text style={[styles.emptyText, isDark && { color: colors.textSecondary }]}>Tidak ada klaim masuk.</Text>
                ) : (
                  incomingClaims.map((item) => (
                    <View key={item.id_klaim} style={[styles.actionCard, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
                      <View style={styles.itemHeaderRow}>
                        <Image source={{ uri: formatPhotoUrl(item.foto_utama || item.foto_url) || 'https://via.placeholder.com/150' }} style={styles.actionImage} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.actionItemTitle, isDark && { color: colors.text }]} numberOfLines={1}>{item.judul}</Text>
                          <Text style={[styles.actionItemMeta, isDark && { color: colors.textSecondary }]}>{item.lokasi}</Text>
                        </View>
                        <View style={styles.foundBadge}>
                          <Text style={styles.foundBadgeText}>{item.status_barang === 'Ditemukan' ? 'FOUND' : 'LOST'}</Text>
                        </View>
                      </View>
                      <View style={styles.claimerRow}>
                        <View>
                          <Text style={[styles.claimerName, isDark && { color: colors.text }]}>{item.nama_pengklaim}</Text>
                          <Text style={[styles.claimerTime, isDark && { color: colors.textSecondary }]}>{formatDisplayDate(item.waktu_klaim || item.created_at)}</Text>
                        </View>
                        <View style={styles.pendingYellowBadge}>
                          <Text style={styles.pendingYellowText}>{item.status_klaim}</Text>
                        </View>
                      </View>
                      <TouchableOpacity
                        style={styles.reviewButton}
                        onPress={() => navigation.navigate('ReviewClaim', { klaim: item, item: { id_barang: item.id_barang, judul: item.judul, lokasi: item.lokasi, foto_utama: item.foto_utama, status: item.status_barang } })}
                      >
                        <Text style={styles.reviewButtonText}>Tinjau & Verifikasi Klaim</Text>
                        <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <Modal visible={!!editingPost} transparent animationType="fade" onRequestClose={() => !savingEdit && setEditingPost(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, isDark && { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, isDark && { color: colors.text }]}>Edit Laporan</Text>
                <Text style={[styles.modalSubtitle, isDark && { color: colors.textSecondary }]}>Perbarui informasi laporan</Text>
              </View>
              <TouchableOpacity style={styles.modalCloseButton} onPress={() => !savingEdit && setEditingPost(null)}>
                <Ionicons name="close" size={20} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 400 }}>
              <Text style={[styles.inputLabel, isDark && { color: colors.text }]}>Judul *</Text>
              <TextInput
                style={[styles.input, isDark && { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editForm.judul || ''}
                onChangeText={(val) => setEditForm(prev => ({ ...prev, judul: val }))}
                placeholder="Judul laporan"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              />

              <Text style={[styles.inputLabel, isDark && { color: colors.text }]}>Kategori *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {kategoriList.map(kat => (
                    <TouchableOpacity
                      key={kat.id_kategori}
                      style={[styles.kategoriChip, editForm.id_kategori === kat.id_kategori && styles.kategoriChipActive]}
                      onPress={() => setEditForm(prev => ({ ...prev, id_kategori: kat.id_kategori }))}
                    >
                      <Text style={[styles.kategoriChipText, editForm.id_kategori === kat.id_kategori && styles.kategoriChipTextActive]}>
                        {kat.nama_kategori}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <Text style={[styles.inputLabel, isDark && { color: colors.text }]}>Lokasi *</Text>
              <TextInput
                style={[styles.input, isDark && { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editForm.lokasi || ''}
                onChangeText={(val) => setEditForm(prev => ({ ...prev, lokasi: val }))}
                placeholder="Lokasi kejadian"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              />

              <Text style={[styles.inputLabel, isDark && { color: colors.text }]}>Tanggal Kejadian * (YYYY-MM-DD)</Text>
              <TextInput
                style={[styles.input, isDark && { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editForm.tanggal_kejadian || ''}
                onChangeText={(val) => setEditForm(prev => ({ ...prev, tanggal_kejadian: val }))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              />

              <Text style={[styles.inputLabel, isDark && { color: colors.text }]}>Deskripsi</Text>
              <TextInput
                style={[styles.input, { height: 80 }, isDark && { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editForm.deskripsi || ''}
                onChangeText={(val) => setEditForm(prev => ({ ...prev, deskripsi: val }))}
                placeholder="Deskripsi laporan"
                placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
                multiline
                textAlignVertical="top"
              />

              <Text style={[styles.inputLabel, isDark && { color: colors.text }]}>Foto</Text>
              <View style={styles.fotoGrid}>
                {editFotoList.filter(f => !f.is_deleted).map(foto => (
                  <View key={foto.id_foto} style={styles.fotoItem}>
                    <Image source={{ uri: formatPhotoUrl(foto.foto_url) }} style={styles.fotoImage} />
                    <TouchableOpacity style={styles.fotoRemoveBtn} onPress={() => handleRemoveFoto(foto.id_foto)}>
                      <Ionicons name="close-circle" size={20} color="#EF4444" />
                    </TouchableOpacity>
                  </View>
                ))}
                <TouchableOpacity style={styles.fotoAddBtn} onPress={handleAddFoto}>
                  <Ionicons name="add-circle-outline" size={32} color="#10B981" />
                  <Text style={styles.fotoAddText}>Tambah</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity style={styles.modalCancelButton} disabled={savingEdit} onPress={() => setEditingPost(null)}>
                <Text style={styles.modalCancelButtonText}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveButton} disabled={savingEdit} onPress={handleSaveEdit}>
                {savingEdit ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                    <Text style={styles.modalSaveButtonText}>Simpan</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 52, backgroundColor: '#FFFFFF' },
  backButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
  headerRightPlaceholder: { width: 36 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 90, gap: 16 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  sectionSubtitle: { fontSize: 12, color: '#64748B' },
  countBadge: { backgroundColor: '#D1FAE5', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999 },
  countBadgeText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  postsList: { gap: 12 },
  postCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#F1F5F9' },
  postImage: { width: 60, height: 60, borderRadius: 12, marginRight: 12 },
  postDetails: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  postTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', flexShrink: 1 },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  typeFound: { backgroundColor: '#DBEAFE' }, typeLost: { backgroundColor: '#FEE2E2' }, typeReturned: { backgroundColor: '#D1FAE5' },
  typeText: { fontSize: 10, fontWeight: '700' },
  typeTextFound: { color: '#2563EB' }, typeTextLost: { color: '#DC2626' }, typeTextReturned: { color: '#047857' },
  postMetaColumn: { gap: 3, marginVertical: 3 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  postMetaText: { fontSize: 11, color: '#64748B', flex: 1 },
  eventDateText: { fontSize: 11, color: '#334155', fontWeight: '500', flex: 1 },
  postUploadTimeText: { fontSize: 10, color: '#94A3B8', flex: 1 },
  postFooter: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  statusPillBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  statusPillDone: { backgroundColor: '#D1FAE5' }, statusPillFound: { backgroundColor: '#DBEAFE' }, statusPillLost: { backgroundColor: '#FEE2E2' },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  statusPillTextDone: { color: '#047857' }, statusPillTextFound: { color: '#2563EB' }, statusPillTextLost: { color: '#DC2626' },
  linkDetailRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  linkDetailText: { fontSize: 12, fontWeight: '600', color: '#10B981' },
  postActionsColumn: { gap: 8, marginLeft: 8 },
  editButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#A7F3D0' },
  deleteButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#FEF2F2', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FECACA' },
  archiveButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D1D5DB' },
  arsipSection: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#F1F5F9', marginTop: 16 },
  arsipLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  arsipTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  arsipSubtitle: { fontSize: 12, color: '#64748B' },
  arsipRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accordionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 1, borderColor: '#F1F5F9', marginTop: 8 },
  accordionTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  claimSectionContent: { gap: 12, marginTop: 4 },
  tabOptionCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FFFFFF', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  tabOptionActive: { backgroundColor: '#ECFDF5', borderColor: '#10B981' },
  tabOptionLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  radioCircle: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  radioCircleActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  tabOptionTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  tabCountPill: { backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999 },
  tabCountText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  claimsSubmittedContainer: { gap: 12, marginTop: 8 },
  subHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  subTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  subDescription: { fontSize: 12, color: '#64748B' },
  claimCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#F1F5F9', gap: 12 },
  claimCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  claimImage: { width: 48, height: 48, borderRadius: 10 },
  claimTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  claimMeta: { fontSize: 12, color: '#64748B' },
  statusBadgePill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  stepperContainer: { gap: 6 },
  stepperTrack: { flexDirection: 'row', gap: 4 },
  stepBar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: '#E2E8F0' },
  stepBarActive: { backgroundColor: '#10B981' },
  stepBarRejected: { backgroundColor: '#EF4444' },
  stepLabelsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  stepLabelActive: { fontSize: 10, fontWeight: '600', color: '#0F172A' },
  stepLabelInactive: { fontSize: 10, color: '#94A3B8' },
  claimNoteText: { fontSize: 12, color: '#64748B' },
  claimsActionContainer: { gap: 12, marginTop: 8 },
  subHeaderAction: { marginBottom: 4 },
  actionCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#F1F5F9', gap: 12 },
  itemHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actionImage: { width: 50, height: 50, borderRadius: 10 },
  actionItemTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  actionItemMeta: { fontSize: 12, color: '#64748B' },
  foundBadge: { backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  foundBadgeText: { color: '#2563EB', fontSize: 10, fontWeight: '700' },
  claimerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  claimerName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  claimerTime: { fontSize: 11, color: '#64748B' },
  pendingYellowBadge: { backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  pendingYellowText: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  reviewButton: { backgroundColor: '#10B981', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 999, gap: 6 },
  reviewButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  emptyText: { fontSize: 13, color: '#94A3B8', fontStyle: 'italic', paddingVertical: 8 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 400, backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, gap: 16 },
  modalHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  modalSubtitle: { fontSize: 12, color: '#64748B', marginTop: 2 },
  modalCloseButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  inputLabel: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: '#0F172A', marginBottom: 12, backgroundColor: '#FFFFFF' },
  kategoriChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0' },
  kategoriChipActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  kategoriChipText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  kategoriChipTextActive: { color: '#FFFFFF' },
  fotoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  fotoItem: { position: 'relative', width: 80, height: 80 },
  fotoImage: { width: 80, height: 80, borderRadius: 8 },
  fotoRemoveBtn: { position: 'absolute', top: -6, right: -6, backgroundColor: '#FFFFFF', borderRadius: 10 },
  fotoAddBtn: { width: 80, height: 80, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  fotoAddText: { fontSize: 10, color: '#10B981', marginTop: 2 },
  modalActionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalCancelButton: { flex: 1, paddingVertical: 12, borderRadius: 999, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  modalCancelButtonText: { fontSize: 14, fontWeight: '600', color: '#64748B' },
  modalSaveButton: { flex: 1.5, paddingVertical: 12, borderRadius: 999, backgroundColor: '#10B981', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  modalSaveButtonText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
    buktiIndicatorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  buktiIndicatorText: { fontSize: 11, fontWeight: '600' },
  stepLabelRejected: { fontSize: 10, fontWeight: '700', color: '#DC2626' },
  stepRejectedNote: { fontSize: 11, color: '#DC2626', fontStyle: 'italic', marginTop: 4 },
});