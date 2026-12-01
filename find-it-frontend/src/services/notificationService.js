import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { saveExpoPushToken, unregisterExpoPushToken } from './finditService';

const LAST_TOKEN_KEY = 'expo_push_token_last';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const registerForPushNotifications = async () => {
  try {
    if (!Device.isDevice) {
      console.log('⚠️ Push notification butuh perangkat fisik (bukan emulator)');
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      console.log('⚠️ Izin notifikasi ditolak');
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      Constants.easConfig?.projectId;
    if (!projectId) {
      console.log('⚠️ EAS Project ID belum ada di app.json');
      return null;
    }

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoPushToken = tokenData.data;
    console.log('🔔 Expo Push Token:', expoPushToken);

    await saveExpoPushToken(
      expoPushToken,
      Platform.OS === 'ios' ? 'iOS' : 'Android'
    );
    // Simpan token lokal agar bisa di-unregister saat logout walau offline-getToken gagal
    try { await AsyncStorage.setItem(LAST_TOKEN_KEY, expoPushToken); } catch (e) {}
    console.log('✅ Token tersimpan ke backend');
    return expoPushToken;
  } catch (error) {
    console.error('❌ Register push gagal:', error.message);
    if (error?.response?.data) {
      console.error('Response backend:', error.response.data);
    }
    return null;
  }
};

// FIX BUG: lepas perangkat dari semua akun saat logout / masuk mode bypass.
// Tidak melempar error: kegagalan unregister tidak boleh memblokir logout.
export const unregisterPushToken = async () => {
  try {
    let token = null;
    try { token = await AsyncStorage.getItem(LAST_TOKEN_KEY); } catch (e) {}
    if (!token) {
      try {
        const projectId =
          Constants.expoConfig?.extra?.eas?.projectId ??
          Constants.easConfig?.projectId;
        if (projectId && Device.isDevice) {
          const t = await Notifications.getExpoPushTokenAsync({ projectId });
          token = t.data;
        }
      } catch (e) {}
    }
    if (!token) return false;
    await unregisterExpoPushToken(token);
    try { await AsyncStorage.removeItem(LAST_TOKEN_KEY); } catch (e) {}
    console.log('🔕 Perangkat dilepas dari notifikasi');
    return true;
  } catch (e) {
    console.log('⚠️ Unregister push gagal (diabaikan):', e?.message);
    return false;
  }
};