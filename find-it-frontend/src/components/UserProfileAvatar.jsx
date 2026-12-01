import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

// Cache in-memory: URI yang pernah sukses / gagal dimuat
const successCache = new Set();
const failCache = new Map(); // uri -> timestamp
const FAIL_TTL = 5 * 60 * 1000; // anggap gagal hanya selama 5 menit

// Panggil setelah user mengganti foto profil agar URI lama tidak dipakai cache
export const clearAvatarCache = (uri) => {
  if (!uri) return;
  successCache.delete(uri);
  failCache.delete(uri);
};

const getInitials = (name) => {
  if (!name || typeof name !== 'string') return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return parts[0].slice(0, 1).toUpperCase();
};

export default function UserProfileAvatar({ uri, name = '', size = 44, style }) {
  const { isDark } = useTheme();

  const resolveInitial = (u) => {
    if (!u) return 'empty';
    if (successCache.has(u)) return 'ready';
    const failedAt = failCache.get(u);
    if (failedAt && Date.now() - failedAt < FAIL_TTL) return 'failed';
    return 'loading';
  };

  const [status, setStatus] = useState(() => resolveInitial(uri));

  useEffect(() => {
    setStatus(resolveInitial(uri));
  }, [uri]);

  const showImage = !!uri && (status === 'loading' || status === 'ready');
  const radius = size / 2;

  return (
    <View
      style={[
        styles.container,
        { width: size, height: size, borderRadius: radius, backgroundColor: isDark ? '#1E3A8A' : '#DBEAFE' },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri }}
          style={[
            styles.image,
            { width: size, height: size, borderRadius: radius },
            status === 'loading' && styles.imageLoading,
          ]}
          onLoad={() => { successCache.add(uri); setStatus('ready'); }}
          onError={() => { failCache.set(uri, Date.now()); setStatus('failed'); }}
        />
      ) : (
        <View style={[styles.fallback, { width: size, height: size, borderRadius: radius }]}>
          {name ? (
            <Text style={[styles.initials, { fontSize: Math.max(12, size * 0.38), color: isDark ? '#93C5FD' : '#1E40AF' }]}>
              {getInitials(name)}
            </Text>
          ) : (
            <Ionicons name="person" size={Math.max(16, size * 0.5)} color={isDark ? '#93C5FD' : '#64748B'} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  image: { resizeMode: 'cover' },
  imageLoading: { opacity: 0.4 },
  fallback: { alignItems: 'center', justifyContent: 'center' },
  initials: { fontWeight: '700' },
});