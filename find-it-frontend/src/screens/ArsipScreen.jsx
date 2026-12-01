import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, Image, TouchableOpacity, ScrollView,
  StatusBar, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import {
  getBarangArsip, formatPhotoUrl, formatKejadianDate,
} from '../services/finditService';
import { useTheme } from '../context/ThemeContext';

export default function ArsipScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const [archivedPosts, setArchivedPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterStatus, setFilterStatus] = useState('Semua');

  const fetchArsip = async () => {
    try {
      const arsipData = await getBarangArsip().catch(() => []);
      if (Array.isArray(arsipData)) setArchivedPosts(arsipData);
    } catch (error) {
      console.log('Arsip data error:', error?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', fetchArsip);
    fetchArsip();
    return unsubscribe;
  }, [navigation]);

  const onRefresh = () => { setRefreshing(true); fetchArsip(); };

  const filteredPosts = filterStatus === 'Semua'
    ? archivedPosts
    : archivedPosts.filter(p => p.status === filterStatus);

  const getPostStatusBadge = (status) => {
    if (status === 'Dikembalikan') return { label: 'DIKEMBALIKAN', badgeStyle: styles.typeReturned, textStyle: styles.typeTextReturned };
    if (status === 'Ditemukan') return { label: 'FOUND', badgeStyle: styles.typeFound, textStyle: styles.typeTextFound };
    return { label: 'LOST', badgeStyle: styles.typeLost, textStyle: styles.typeTextLost };
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, isDark && { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={isDark ? colors.card : '#FFFFFF'} />

      {/* Header */}
      <View style={[styles.header, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity style={[styles.backButton, isDark && { backgroundColor: '#334155' }]} onPress={() => navigation?.goBack?.()}>
          <Ionicons name="arrow-back" size={20} color={isDark ? colors.text : '#0F172A'} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, isDark && { color: colors.text }]}>Arsip</Text>
        <View style={styles.headerRightPlaceholder} />
      </View>

      {/* Filter chips: ScrollView horizontal dengan tinggi otomatis (flexGrow: 0) */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={[styles.filterContainer, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}
        contentContainerStyle={styles.filterContent}
      >
        {['Semua', 'Hilang', 'Ditemukan', 'Dikembalikan'].map(status => {
          const isActive = filterStatus === status;
          const count = status === 'Semua'
            ? archivedPosts.length
            : archivedPosts.filter(p => p.status === status).length;
          return (
            <TouchableOpacity
              key={status}
              style={[
                styles.filterChip,
                isDark && !isActive && { backgroundColor: colors.card, borderColor: colors.border },
                isActive && styles.filterChipActive,
              ]}
              onPress={() => setFilterStatus(status)}
              activeOpacity={0.8}
            >
              <Text style={[
                styles.filterChipText,
                isDark && !isActive && { color: colors.textSecondary },
                isActive && styles.filterChipTextActive,
              ]}>
                {status}
              </Text>
              <View style={[styles.filterCountPill, isActive && styles.filterCountPillActive]}>
                <Text style={[styles.filterCountText, isActive && styles.filterCountTextActive]}>{count}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* List arsip */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {filteredPosts.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={[styles.emptyIconCircle, isDark && { backgroundColor: '#334155' }]}>
              <Ionicons name="archive-outline" size={36} color={isDark ? '#94A3B8' : '#94A3B8'} />
            </View>
            <Text style={[styles.emptyTitle, isDark && { color: colors.text }]}>Belum ada laporan diarsipkan</Text>
            <Text style={[styles.emptyText, isDark && { color: colors.textSecondary }]}>
              Laporan berstatus Selesai yang kamu arsipkan akan muncul di sini.
            </Text>
          </View>
        ) : (
          <View style={styles.postsList}>
            {filteredPosts.map((item) => {
              const postStatus = getPostStatusBadge(item.status);
              const photoUrl = formatPhotoUrl(item.foto_utama || item.foto_url);
              return (
                <TouchableOpacity
                  key={item.id_barang}
                  style={[styles.postCard, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
                  onPress={() => navigation.navigate('DetailItem', { id_barang: item.id_barang })}
                  activeOpacity={0.85}
                >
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
                        <Ionicons name="archive-outline" size={13} color="#6B7280" />
                        <Text style={[styles.postMetaText, isDark && { color: colors.textSecondary }]}>
                          Diarsipkan: {formatKejadianDate(item.archived_at)}
                        </Text>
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
                          {item.status}
                        </Text>
                      </View>
                      <Feather name="chevron-right" size={16} color="#10B981" />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, height: 52, backgroundColor: '#FFFFFF',
    borderBottomWidth: 1, borderBottomColor: '#F1F5F9',
  },
  backButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
  headerRightPlaceholder: { width: 36 },

  // KUNCI PERBAIKAN: flexGrow 0 agar tinggi mengikuti isi, tidak merebut layar
  filterContainer: {
    flexGrow: 0,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  // KUNCI PERBAIKAN: alignItems center agar chip tidak stretch vertikal
  filterContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  filterChipText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  filterChipTextActive: { color: '#FFFFFF' },
  filterCountPill: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: 999,
    minWidth: 20,
    alignItems: 'center',
  },
  filterCountPillActive: { backgroundColor: 'rgba(255,255,255,0.25)' },
  filterCountText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  filterCountTextActive: { color: '#FFFFFF' },

  scrollContent: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 90, gap: 12 },
  postsList: { gap: 12 },
  postCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#F1F5F9',
  },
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
  postFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  statusPillBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  statusPillDone: { backgroundColor: '#D1FAE5' }, statusPillFound: { backgroundColor: '#DBEAFE' }, statusPillLost: { backgroundColor: '#FEE2E2' },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  statusPillTextDone: { color: '#047857' }, statusPillTextFound: { color: '#2563EB' }, statusPillTextLost: { color: '#DC2626' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 32, gap: 6 },
  emptyIconCircle: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginBottom: 2 },
  emptyText: { fontSize: 13, color: '#94A3B8', textAlign: 'center', lineHeight: 18 },
});