import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * Indikator status pesan (mirip WhatsApp/iMessage).
 *
 * Props:
 * - status: 'pending' | 'sent' | 'read' | 'failed'
 * - size: ukuran ikon (default 14)
 */
export default function MessageStatusIcon({ status = 'sent', size = 14 }) {
  const renderIcon = () => {
    switch (status) {
      case 'pending':
        return <Ionicons name="checkmark" size={size} color="#ffffff" />;
      case 'sent':
        return (
          <View style={styles.doubleCheck}>
            <Ionicons name="checkmark-done" size={size} color="#ffffff" />
          </View>
        );
      case 'read':
        return (
          <View style={styles.doubleCheck}>
            <Ionicons name="checkmark-done" size={size} color="#2f3dff" />
          </View>
        );
      case 'failed':
        return <Ionicons name="alert-circle" size={size} color="#EF4444" />;
      default:
        return null;
    }
  };

  return <View style={styles.container}>{renderIcon()}</View>;
}

const styles = StyleSheet.create({
  container: { justifyContent: 'center', alignItems: 'center' },
  doubleCheck: { flexDirection: 'row', alignItems: 'center' },
});