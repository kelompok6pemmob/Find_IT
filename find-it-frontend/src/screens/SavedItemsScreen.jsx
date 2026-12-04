import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, Image, TouchableOpacity, FlatList,
  StatusBar, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import SwipeTabWrapper from '../components/SwipeTabWrapper';
import { showCustomAlert } from '../context/AlertContext';
import { useTheme } from '../context/ThemeContext';
import {
  getSavedItems, unsaveItem, formatPhotoUrl, formatKejadianDate,
  getWaktuUpload, getPostUploadTimes,
} from '../services/finditService';

const getBadgeInfo = (status) => {
  if (status === 'Dikembalikan') return { label: 'DIKEMBALIKAN', bg: '#D1FAE5', fg: '#047857' };
  if (status === 'Ditemukan') return { label: 'DITEMUKAN', bg: '#DBEAFE', fg: '#2563EB' };
  return { label: 'HILANG', bg: '#FEE2E2', fg: '#DC2626' };
};

export default function SavedItemsScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const [savedList, setSavedList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadMeta, setUploadMeta] = useState({});

  const fetchSaved = async () => {
    try {
      const [data, meta] = await Promise.all([
        getSavedItems().catch(() => null),
        getPostUploadTimes().catch(() => ({})),
      ]);
      if (meta) setUploadMeta(meta);
      setSavedList(Array.isArray(data) ? data : []);
    } catch (e) {
      setSavedList([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', fetchSaved);
    fetchSaved();
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);

  const onRefresh = () => { setRefreshing(true); fetchSaved(); };

  const handleRemoveBookmark = (item) => {
    showCustomAlert({
      title: 'Hapus dari Simpanan?',
      message: `Apakah kamu ingin menghapus "${item.judul}" dari daftar barang tersimpan?`,
      type: 'warning',
      buttons: [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            try {
              await unsaveItem(item.id_barang);
              setSavedList((prev) => prev.filter((i) => i.id_barang !== item.id_barang));
            } catch (err) {
              showCustomAlert({ title: 'Gagal Menghapus', message: err?.response?.data?.message || 'Coba lagi.', type: 'error' });
            }
          },
        },
      ],
    });
  };

  const renderSavedCard = ({ item }) => {
    const badge = getBadgeInfo(item.status);
    const imageUrl = formatPhotoUrl(item.foto_utama);

    return (
      <TouchableOpacity
        style={[styles.card, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
        activeOpacity={0.85}
        onPress={() =>
          navigation.navigate('DetailItem', {
            id_barang: item.id_barang,
            item: {
              id_barang: item.id_barang,
              judul: item.judul,
              lokasi: item.lokasi,
              status: item.status,
              tanggal_kejadian: item.tanggal_kejadian,
              foto_utama: item.foto_utama,
              nama_pengunggah: item.nama_pengunggah,
              id_user: item.id_pengunggah,
            },
          })
        }
      >
        <Image source={{ uri: imageUrl || 'https://via.placeholder.com/150' }} style={styles.itemImage} />

        <View style={styles.cardDetails}>
          <View style={styles.titleRow}>
            <Text style={[styles.itemTitle, isDark && { color: colors.text }]} numberOfLines={1}>
              {item.judul}
            </Text>
            <View style={[styles.badge, { backgroundColor: badge.bg }]}>
              <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={14} color="#64748B" />
            <Text style={[styles.infoText, isDark && { color: colors.textSecondary }]} numberOfLines={1}>
              {item.lokasi}
            </Text>
          </View>

          <Text style={[styles.timeText, isDark && { color: colors.textSecondary }]}>
            Kejadian: {formatKejadianDate(item.tanggal_kejadian)} • Diposting {getWaktuUpload(item, uploadMeta)}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.bookmarkButton}
          activeOpacity={0.7}
          onPress={() => handleRemoveBookmark(item)}
        >
          <Ionicons name="bookmark" size={18} color="#10B981" />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: colors.background }]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={isDark ? colors.card : '#FFFFFF'}
      />

      <SwipeTabWrapper
        onSwipeRight={() => navigation.navigate('ChatTab')}
        onSwipeLeft={() => navigation.navigate('ProfileTab')}
      >
        <View style={[styles.header, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <Text style={[styles.headerTitle, isDark && { color: colors.text }]}>Saved Items</Text>
        </View>

        {loading ? (
          <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator size="large" color="#10B981" />
          </View>
        ) : (
          <FlatList
            data={savedList}
            keyExtractor={(item) => String(item.id_barang)}
            renderItem={renderSavedCard}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 24 }}>
                <Feather name="bookmark" size={48} color="#94A3B8" style={{ marginBottom: 16 }} />
                <Text style={{ fontSize: 18, fontWeight: '700', color: isDark ? colors.text : '#0F172A', marginBottom: 8 }}>
                  Belum ada barang tersimpan
                </Text>
                <Text style={{ fontSize: 13, color: isDark ? colors.textSecondary : '#64748B', textAlign: 'center', lineHeight: 20, marginBottom: 20 }}>
                  Simpan laporan barang yang ingin kamu pantau dengan menekan tombol bookmark pada detail barang.
                </Text>
                <TouchableOpacity
                  style={{ backgroundColor: '#10B981', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 9999 }}
                  onPress={() => navigation.navigate('HomeTab')}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: 14 }}>
                    Jelajahi Beranda
                  </Text>
                </TouchableOpacity>
              </View>
            }
          />
        )}
      </SwipeTabWrapper>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { paddingHorizontal: 20, paddingVertical: 14, backgroundColor: '#FFFFFF' },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#0F172A' },
  listContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 90, gap: 12 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    borderRadius: 18, padding: 12, borderWidth: 1, borderColor: '#F1F5F9',
  },
  itemImage: { width: 72, height: 72, borderRadius: 14, marginRight: 12 },
  cardDetails: { flex: 1, gap: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', flexShrink: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  infoText: { fontSize: 12, color: '#64748B' },
  timeText: { fontSize: 11, color: '#94A3B8' },
  bookmarkButton: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#ECFDF5',
    alignItems: 'center', justifyContent: 'center', marginLeft: 8,
  },
});