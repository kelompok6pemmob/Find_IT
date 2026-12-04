import React, { useState, useEffect, useCallback, useRef, memo } from 'react';
import {
  View, Text, StyleSheet, Image, TextInput, TouchableOpacity,
  FlatList, ScrollView, StatusBar, ActivityIndicator, RefreshControl, AppState,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  getBarangList, getKategori, formatPhotoUrl, formatKejadianDate,
  getWaktuUpload, getPostUploadTimes,
} from '../services/finditService';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SwipeTabWrapper from '../components/SwipeTabWrapper';
import { useTheme } from '../context/ThemeContext';
import UserProfileAvatar from '../components/UserProfileAvatar';
import { useUnread, formatBadge } from '../context/UnreadContext';

const BASE_CATEGORIES = [
  { label: 'Semua', value: 'ALL', id_kategori: null },
  { label: 'Hilang', value: 'Hilang', id_kategori: null },
  { label: 'Ditemukan', value: 'Ditemukan', id_kategori: null },
];

const AUTO_REFRESH_MS = 15000;

const getStatusBadgeInfo = (status) => {
  if (status === 'Dikembalikan') return { label: 'DIKEMBALIKAN', badgeStyle: styles.badgeReturned, eventLabel: 'Dikembalikan' };
  if (status === 'Ditemukan') return { label: 'DITEMUKAN', badgeStyle: styles.badgeFound, eventLabel: 'Ditemukan' };
  return { label: 'HILANG', badgeStyle: styles.badgeLost, eventLabel: 'Kehilangan' };
};

const ItemCard = memo(function ItemCard({ item, isDark, colors, currentUserId, userName, uploadMeta, onPress }) {
  const statusInfo = getStatusBadgeInfo(item.status);
  const imageUrl = formatPhotoUrl(item.foto_utama || item.foto_url);
  const isMyPost = Boolean(currentUserId && item.id_user && Number(item.id_user) === Number(currentUserId));
  const authorName = isMyPost && userName ? `${userName} (Saya)` : (item.nama_pengunggah || 'Mahasiswa');

  return (
    <TouchableOpacity
      style={[styles.card, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
      activeOpacity={0.9}
      onPress={() => onPress(item)}
    >
      <View style={styles.imageContainer}>
        <Image
          source={{ uri: imageUrl || 'https://via.placeholder.com/300x200?text=No+Image' }}
          style={styles.cardImage}
          resizeMethod="resize"
          fadeDuration={0}
        />
        <View style={[styles.badge, statusInfo.badgeStyle]}>
          <Text style={styles.badgeText}>{statusInfo.label}</Text>
        </View>
      </View>
      <View style={styles.cardContent}>
        <Text style={[styles.cardTitle, isDark && { color: colors.text }]} numberOfLines={1}>{item.judul}</Text>
        <View style={styles.authorRow}>
          <Ionicons name="person-circle-outline" size={13} color={isDark ? '#34D399' : '#047857'} />
          <Text style={[styles.authorText, isDark ? { color: '#34D399' } : { color: '#047857' }]} numberOfLines={1}>
            {authorName}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Ionicons name="location-outline" size={13} color={isDark ? '#94A3B8' : '#64748B'} />
          <Text style={[styles.infoText, isDark && { color: colors.textSecondary }]} numberOfLines={1}>{item.lokasi}</Text>
        </View>
        <View style={styles.dateRow}>
          <Ionicons name="calendar-outline" size={12} color="#10B981" />
          <Text style={[styles.eventDateText, isDark && { color: colors.text }]} numberOfLines={1}>
            {statusInfo.eventLabel}: {formatKejadianDate(item.tanggal_kejadian || item.tanggal)}
          </Text>
        </View>
        <View style={styles.timeRow}>
          <Ionicons name="time-outline" size={11} color="#94A3B8" />
          <Text style={[styles.timeText, isDark && { color: colors.textSecondary }]} numberOfLines={1}>Diposting {getWaktuUpload(item, uploadMeta)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

export default function HomeScreen({ navigation }) {
  const { isDark, colors } = useTheme();
  const { unreadNotif, refreshUnread } = useUnread();
  const [categories, setCategories] = useState(BASE_CATEGORIES);
  const [activeCategory, setActiveCategory] = useState(BASE_CATEGORIES[0]);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [dropdownTop, setDropdownTop] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userName, setUserName] = useState('Mahasiswa UINSA');
  const [userPhoto, setUserPhoto] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [uploadMeta, setUploadMeta] = useState({});
  const signatureRef = useRef('');
  const appStateRef = useRef(AppState.currentState);
  const rootRef = useRef(null);
  const categoryAnchorRef = useRef(null);

  useEffect(() => {
    const loadUserData = async () => {
      try {
        const saved = await AsyncStorage.getItem('user_data');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.id_user) setCurrentUserId(parsed.id_user);
          if (parsed.nama) setUserName(parsed.nama);
          if (parsed.foto_profil) setUserPhoto(formatPhotoUrl(parsed.foto_profil));
        }
        const meta = await getPostUploadTimes();
        setUploadMeta(meta);
      } catch (e) {}
    };
    const unsubscribe = navigation.addListener('focus', () => {
      loadUserData();
      refreshUnread();
      fetchBarang(true, true);
    });
    loadUserData();
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navigation]);

  useEffect(() => {
    const fetchDynamicCategories = async () => {
      try {
        const data = await getKategori();
        if (Array.isArray(data) && data.length > 0) {
          const formattedBackendCats = data.map((k) => ({
            label: k.nama_kategori, value: 'ALL', id_kategori: k.id_kategori,
          }));
          setCategories([...BASE_CATEGORIES, ...formattedBackendCats]);
        }
      } catch (err) {}
    };
    fetchDynamicCategories();
  }, []);

  const fetchBarang = async (silent = false, force = false) => {
    try {
      const params = {};
      if (activeCategory.value !== 'ALL') params.status = activeCategory.value;
      if (activeCategory.id_kategori) params.id_kategori = activeCategory.id_kategori;
      const data = await getBarangList(params);
      if (Array.isArray(data)) {
        const sig = data.map((i) => [i.id_barang, i.status, i.judul, i.created_at].join(':')).join('|');
        // force = ganti kategori / refresh manual: hasil kosong pun wajib diterapkan
        if (force || sig !== signatureRef.current) {
          signatureRef.current = sig;
          setItems(data);
        }
      }
    } catch (error) {
      console.log('Error fetch barang:', error?.message);
    } finally {
      if (!silent) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    setLoading(true);
    fetchBarang(false, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (appStateRef.current === 'active') fetchBarang(true);
    }, AUTO_REFRESH_MS);
    const sub = AppState.addEventListener('change', (next) => {
      appStateRef.current = next;
      if (next === 'active') fetchBarang(true);
    });
    return () => {
      clearInterval(interval);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory]);

  const onRefresh = () => { setRefreshing(true); fetchBarang(false, true); };

  const filteredItems = items.filter(
    (item) => item.judul?.toLowerCase().includes(searchQuery.toLowerCase()) || item.lokasi?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handlePressItem = useCallback((item) => {
    navigation.navigate('DetailItem', { id_barang: item.id_barang, item });
  }, [navigation]);

  const renderItem = useCallback(({ item }) => (
    <ItemCard
      item={item}
      isDark={isDark}
      colors={colors}
      currentUserId={currentUserId}
      userName={userName}
      uploadMeta={uploadMeta}
      onPress={handlePressItem}
    />
  ), [isDark, colors, currentUserId, userName, uploadMeta, handlePressItem]);

  // Buka/tutup dropdown dengan posisi diukur dari tombol kategori (melayang di root)
  const toggleCategoryDropdown = () => {
    if (categoryOpen) { setCategoryOpen(false); return; }
    const anchor = categoryAnchorRef.current;
    const root = rootRef.current;
    if (anchor && root) {
      anchor.measureInWindow((ax, ay, aw, ah) => {
        root.measureInWindow((rx, ry) => {
          setDropdownTop(ay - ry + ah + 6);
          setCategoryOpen(true);
        });
      });
    } else {
      setDropdownTop(null);
      setCategoryOpen(true);
    }
  };

  const listHeader = (
    <View>
      <View style={styles.header}>
        <TouchableOpacity style={styles.userInfo} activeOpacity={0.8} onPress={() => navigation.navigate('ProfileTab')}>
          <UserProfileAvatar uri={userPhoto} name={userName} size={44} style={styles.avatar} />
          <View>
            <Text style={[styles.greeting, isDark && { color: colors.textSecondary }]}>Selamat Datang!</Text>
            <Text style={[styles.userName, isDark && { color: colors.text }]}>Hello, {userName}</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.notificationButton, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => navigation.navigate('Notifications')}
        >
          <Ionicons name="notifications-outline" size={22} color={isDark ? colors.text : '#0F172A'} />
          {formatBadge(unreadNotif) && (
            <View style={styles.notifBadge}>
              <Text style={styles.notifBadgeText}>{formatBadge(unreadNotif)}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.searchCategoryWrap}>
        <View ref={categoryAnchorRef} collapsable={false} style={styles.searchRow}>
          <View style={[styles.searchContainer, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name="search-outline" size={20} color="#94A3B8" style={styles.searchIcon} />
            <TextInput
              placeholder="Cari barang hilang atau ditemukan..."
              placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              style={[styles.searchInput, isDark && { color: colors.text }]}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
          <TouchableOpacity
            style={styles.categoryButton}
            activeOpacity={0.85}
            onPress={toggleCategoryDropdown}
          >
            <Ionicons name="grid-outline" size={16} color="#FFFFFF" />
            <Text style={styles.categoryButtonText} numberOfLines={1}>{activeCategory.label}</Text>
            <Ionicons name={categoryOpen ? 'chevron-up' : 'chevron-down'} size={14} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView ref={rootRef} style={[styles.container, isDark && { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={isDark ? colors.background : '#F8FAFC'} />
      <SwipeTabWrapper onSwipeLeft={() => navigation.navigate('ChatTab')}>
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#10B981" />
          </View>
        ) : (
          <FlatList
            data={filteredItems}
            keyExtractor={(item) => String(item.id_barang)}
            renderItem={renderItem}
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.gridContainer}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="search-outline" size={48} color={isDark ? '#475569' : '#94A3B8'} style={{ marginBottom: 12 }} />
                <Text style={[styles.emptyTitle, isDark && { color: colors.text }]}>Tidak ada barang ditemukan</Text>
                <Text style={[styles.emptyText, isDark && { color: colors.textSecondary }]}>
                  Coba ubah filter atau kata kunci pencarian
                </Text>
              </View>
            }
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            showsVerticalScrollIndicator={false}
            windowSize={5}
            maxToRenderPerBatch={6}
            initialNumToRender={6}
            updateCellsBatchingPeriod={50}
            removeClippedSubviews={true}
          />
        )}
      </SwipeTabWrapper>

      {/* DROPDOWN MELAYANG DI LEVEL ROOT (pasti di atas semua konten) */}
      {categoryOpen && (
        <View
          pointerEvents="box-none"
          style={[styles.dropdownOverlay, dropdownTop !== null ? { top: dropdownTop } : { top: 120 }]}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={styles.dropdownBackdrop}
            onPress={() => setCategoryOpen(false)}
          />
          <View style={[styles.categoryDropdownList, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
            <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={false} style={{ maxHeight: 224 }}>
              {categories.map((cat, index) => {
                const isActive = activeCategory.label === cat.label;
                return (
                  <TouchableOpacity
                    key={`${cat.label}_${index}`}
                    style={[styles.categoryOption, isActive && styles.categoryOptionActive]}
                    onPress={() => { setActiveCategory(cat); setCategoryOpen(false); }}
                  >
                    <Text style={[styles.categoryOptionText, isDark && { color: colors.text }, isActive && styles.categoryOptionTextActive]}>
                      {cat.label}
                    </Text>
                    {isActive && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, marginTop: 12, marginBottom: 20 },
  userInfo: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {},
  greeting: { fontSize: 12, color: '#64748B' },
  userName: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  notificationButton: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#F1F5F9',
  },
  notifBadge: {
    position: 'absolute', top: -4, right: -4,
    backgroundColor: '#EF4444', borderRadius: 10,
    minWidth: 20, height: 20, paddingHorizontal: 5,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#FFFFFF',
  },
  notifBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  searchCategoryWrap: { marginHorizontal: 20, marginBottom: 16 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchContainer: {
    flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFFFF',
    paddingHorizontal: 14, borderRadius: 16, height: 50,
    borderWidth: 1, borderColor: '#F1F5F9',
  },
  searchIcon: { marginRight: 10 },
  searchInput: { flex: 1, fontSize: 14, color: '#0F172A' },
  categoryButton: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#10B981', borderRadius: 16, paddingHorizontal: 14, height: 50,
    maxWidth: '52%',
  },
  categoryButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700', flexShrink: 1 },
  dropdownOverlay: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    zIndex: 999, elevation: 999,
  },
  dropdownBackdrop: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'transparent',
  },
  categoryDropdownList: {
    position: 'absolute', top: 0, left: 20, right: 20,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0',
    borderRadius: 12, overflow: 'hidden',
    zIndex: 1000, elevation: 24,
    shadowColor: '#000000', shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12, shadowRadius: 12,
  },
  categoryOption: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: '#F1F5F9',
  },
  categoryOptionActive: { backgroundColor: '#10B981', borderBottomColor: '#10B981' },
  categoryOptionText: { fontSize: 14, color: '#334155', fontWeight: '500' },
  categoryOptionTextActive: { color: '#FFFFFF', fontWeight: '700' },
  gridContainer: { paddingBottom: 90 },
  gridRow: { justifyContent: 'space-between', marginBottom: 16, paddingHorizontal: 20 },
  card: {
    width: '48%', backgroundColor: '#FFFFFF', borderRadius: 18, overflow: 'hidden',
    borderWidth: 1, borderColor: '#F1F5F9',
  },
  imageContainer: { position: 'relative', width: '100%', height: 130 },
  cardImage: { width: '100%', height: '100%' },
  badge: { position: 'absolute', top: 10, left: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  badgeFound: { backgroundColor: '#3B82F6' },
  badgeLost: { backgroundColor: '#EF4444' },
  badgeReturned: { backgroundColor: '#10B981' },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  cardContent: { padding: 12 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginBottom: 4 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  authorText: { fontSize: 11, color: '#047857', fontWeight: '600', flex: 1 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 3 },
  infoText: { fontSize: 11, color: '#64748B', flex: 1 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 3 },
  eventDateText: { fontSize: 11, color: '#334155', fontWeight: '500', flex: 1 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  timeText: { fontSize: 10, color: '#94A3B8' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyContainer: { paddingVertical: 60, alignItems: 'center', paddingHorizontal: 32 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 4, textAlign: 'center' },
  emptyText: { fontSize: 13, color: '#94A3B8', textAlign: 'center', lineHeight: 18 },
});