import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getChatRoomsSaya, getNotifikasi } from '../services/finditService';
import { registerForPushNotifications } from '../services/notificationService';

const UnreadContext = createContext(null);

export const useUnread = () => useContext(UnreadContext);

export const formatBadge = (count) => {
  if (!count || count <= 0) return null;
  return count > 99 ? '99+' : String(count);
};

export function UnreadProvider({ children }) {
  const [unreadChat, setUnreadChat] = useState(0);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const appState = useRef(AppState.currentState);

  const refreshUnread = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('user_token');
      if (!token) {
        setUnreadChat(0);
        setUnreadNotif(0);
        return;
      }
      const [rooms, notif] = await Promise.all([
        getChatRoomsSaya().catch(() => null),
        getNotifikasi().catch(() => null),
      ]);
      if (Array.isArray(rooms)) {
        const total = rooms.reduce((sum, r) => sum + (Number(r.belum_dibaca) || 0), 0);
        setUnreadChat(total);
      }
      if (notif && typeof notif.belum_dibaca === 'number') {
        setUnreadNotif(notif.belum_dibaca);
      }
    } catch (e) {}
  }, []);

  // Daftarkan ulang token hanya jika ada sesi asli (bukan bypass).
  // Membuat perangkat lain milik user yang sama aktif kembali saat app dibuka.
  const reRegisterPush = useCallback(async () => {
    try {
      const token = await AsyncStorage.getItem('user_token');
      if (token && token !== 'dummy_bypass_token_123') {
        await registerForPushNotifications();
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    refreshUnread();
    reRegisterPush();

    const interval = setInterval(() => {
      if (appState.current === 'active') refreshUnread();
    }, 15000);

    const appSub = AppState.addEventListener('change', (next) => {
      appState.current = next;
      if (next === 'active') {
        refreshUnread();
        reRegisterPush();
      }
    });

    const receivedSub = Notifications.addNotificationReceivedListener(() => {
      refreshUnread();
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener(() => {
      setTimeout(() => refreshUnread(), 500);
    });

    return () => {
      clearInterval(interval);
      appSub.remove();
      receivedSub.remove();
      responseSub.remove();
    };
  }, [refreshUnread, reRegisterPush]);

  return (
    <UnreadContext.Provider value={{ unreadChat, unreadNotif, refreshUnread }}>
      {children}
    </UnreadContext.Provider>
  );
}