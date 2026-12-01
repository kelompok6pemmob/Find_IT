import React, { useEffect, useState } from 'react';
import { View, TouchableOpacity, Text, Modal, StyleSheet } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons, Feather } from '@expo/vector-icons';
import { AlertProvider } from './src/context/AlertContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { UnreadProvider, useUnread, formatBadge } from './src/context/UnreadContext';
import {
  navigationRef,
  setupNotificationNavigation,
  handleColdStartNotification,
} from './src/services/notificationNavigation';

import SplashScreen from './src/screens/SplashScreen';
import WelcomeScreen from './src/screens/WelcomeScreen';
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';

import HomeScreen from './src/screens/HomeScreen';
import ChatListScreen from './src/screens/ChatListScreen';
import CreateReportScreen from './src/screens/CreateReportScreen';
import SavedItemsScreen from './src/screens/SavedItemsScreen';
import ProfileScreen from './src/screens/ProfileScreen';

import DetailItemScreen from './src/screens/DetailItemScreen';
import ClaimFormScreen from './src/screens/ClaimFormScreen';
import ReviewClaimScreen from './src/screens/ReviewClaimScreen';
import DirectChatScreen from './src/screens/DirectChatScreen';
import EditProfileScreen from './src/screens/EditProfileScreen';
import MyActivityScreen from './src/screens/MyActivityScreen';
import ArsipScreen from './src/screens/ArsipScreen';
import NotificationScreen from './src/screens/NotificationScreen';
import AccountSecurityScreen from './src/screens/AccountSecurityScreen';
import NotificationSettingsScreen from './src/screens/NotificationSettingsScreen';
import AppearanceSettingsScreen from './src/screens/AppearanceSettingsScreen';
import HelpSupportScreen from './src/screens/HelpSupportScreen';
import AboutScreen from './src/screens/AboutScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabNavigator({ navigation }) {
  const { isDark, colors } = useTheme();
  const { unreadChat } = useUnread();
  const [reportModalVisible, setReportModalVisible] = useState(false);

  const openCreateReport = (type) => {
    setReportModalVisible(false);
    navigation.navigate('CreateReport', { initialType: type });
  };

  return (
    <>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarShowLabel: true,
          tabBarActiveTintColor: '#10B981',
          tabBarInactiveTintColor: isDark ? '#64748B' : '#94A3B8',
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginTop: -2 },
          tabBarStyle: {
            height: 68,
            paddingBottom: 8,
            paddingTop: 8,
            backgroundColor: isDark ? '#1E293B' : '#FFFFFF',
            borderTopWidth: 1,
            borderTopColor: isDark ? '#334155' : '#F1F5F9',
            overflow: 'visible',
            elevation: 10,
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: -3 },
            shadowOpacity: isDark ? 0.35 : 0.06,
            shadowRadius: 8,
          },
          tabBarIcon: ({ color, focused }) => {
            if (route.name === 'HomeTab') return <Ionicons name={focused ? 'home' : 'home-outline'} size={24} color={color} />;
            if (route.name === 'ChatTab') return <Ionicons name={focused ? 'chatbubble-ellipses' : 'chatbubble-outline'} size={24} color={color} />;
            if (route.name === 'SavedTab') return <Ionicons name={focused ? 'bookmark' : 'bookmark-outline'} size={24} color={color} />;
            if (route.name === 'ProfileTab') return <Ionicons name={focused ? 'person' : 'person-outline'} size={24} color={color} />;
          },
        })}
      >
        <Tab.Screen name="HomeTab" component={HomeScreen} options={{ tabBarLabel: 'Home' }} />
        <Tab.Screen
          name="ChatTab"
          component={ChatListScreen}
          options={{
            tabBarLabel: 'Chat',
            tabBarBadge: formatBadge(unreadChat) || undefined,
            tabBarBadgeStyle: { backgroundColor: '#EF4444', color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
          }}
        />
        <Tab.Screen
          name="CreateReportTab"
          component={CreateReportScreen}
          listeners={{ tabPress: (e) => { e.preventDefault(); } }}
          options={{
            tabBarLabel: () => null,
            tabBarButton: () => (
              <TouchableOpacity
                style={{ top: -24, justifyContent: 'center', alignItems: 'center' }}
                activeOpacity={0.88}
                onPress={() => setReportModalVisible(true)}
              >
                <View
                  style={{
                    width: 58, height: 58, borderRadius: 29, backgroundColor: '#059669',
                    justifyContent: 'center', alignItems: 'center',
                    shadowColor: '#059669', shadowOffset: { width: 0, height: 6 },
                    shadowOpacity: 0.35, shadowRadius: 8, elevation: 8,
                  }}
                >
                  <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2.2, borderColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' }}>
                    <Ionicons name="add" size={24} color="#FFFFFF" />
                  </View>
                </View>
              </TouchableOpacity>
            ),
          }}
        />
        <Tab.Screen name="SavedTab" component={SavedItemsScreen} options={{ tabBarLabel: 'Saved' }} />
        <Tab.Screen name="ProfileTab" component={ProfileScreen} options={{ tabBarLabel: 'Profile' }} />
      </Tab.Navigator>

      <Modal
        visible={reportModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setReportModalVisible(false)}
      >
        <TouchableOpacity
          style={modalStyles.overlay}
          activeOpacity={1}
          onPress={() => setReportModalVisible(false)}
        >
          <View style={[modalStyles.sheet, isDark && { backgroundColor: colors.card }]}>
            <View style={modalStyles.grabber} />
            <Text style={[modalStyles.sheetTitle, isDark && { color: colors.text }]}>Buat Laporan Baru</Text>
            <Text style={[modalStyles.sheetSubtitle, isDark && { color: colors.textSecondary }]}>
              Pilih jenis laporan yang ingin kamu buat
            </Text>

            <TouchableOpacity
              style={[modalStyles.option, isDark && { backgroundColor: colors.background, borderColor: colors.border }]}
              activeOpacity={0.85}
              onPress={() => openCreateReport('LOST')}
            >
              <View style={modalStyles.optionIconLost}>
                <Ionicons name="search-outline" size={22} color="#DC2626" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[modalStyles.optionTitle, isDark && { color: colors.text }]}>Kehilangan</Text>
                <Text style={[modalStyles.optionDesc, isDark && { color: colors.textSecondary }]}>
                  Saya kehilangan barang dan ingin mencarinya
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color="#94A3B8" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[modalStyles.option, isDark && { backgroundColor: colors.background, borderColor: colors.border }]}
              activeOpacity={0.85}
              onPress={() => openCreateReport('FOUND')}
            >
              <View style={modalStyles.optionIconFound}>
                <Ionicons name="hand-right-outline" size={22} color="#2563EB" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[modalStyles.optionTitle, isDark && { color: colors.text }]}>Menemukan</Text>
                <Text style={[modalStyles.optionDesc, isDark && { color: colors.textSecondary }]}>
                  Saya menemukan barang milik orang lain
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color="#94A3B8" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[modalStyles.cancelBtn, isDark && { backgroundColor: colors.background }]}
              onPress={() => setReportModalVisible(false)}
            >
              <Text style={[modalStyles.cancelText, isDark && { color: colors.textSecondary }]}>Batal</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

function AppContent() {
  const { isDark } = useTheme();

  useEffect(() => setupNotificationNavigation(), []);

  const navigationTheme = isDark
    ? { ...DarkTheme, colors: { ...DarkTheme.colors, background: '#0F172A', card: '#1E293B', text: '#F8FAFC', border: '#334155', primary: '#10B981' } }
    : { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: '#F8FAFC', card: '#FFFFFF', text: '#0F172A', border: '#F1F5F9', primary: '#10B981' } };

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navigationTheme}
      onReady={() => { handleColdStartNotification(); }}
    >
      <Stack.Navigator initialRouteName="Splash" screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="MainTabs" component={MainTabNavigator} />
        <Stack.Screen name="CreateReport" component={CreateReportScreen} />
        <Stack.Screen name="DetailItem" component={DetailItemScreen} />
        <Stack.Screen name="ClaimForm" component={ClaimFormScreen} />
        <Stack.Screen name="ReviewClaim" component={ReviewClaimScreen} />
        <Stack.Screen name="DirectChat" component={DirectChatScreen} />
        <Stack.Screen name="EditProfile" component={EditProfileScreen} />
        <Stack.Screen name="MyActivity" component={MyActivityScreen} />
        <Stack.Screen name="Arsip" component={ArsipScreen} />
        <Stack.Screen name="Notifications" component={NotificationScreen} />
        <Stack.Screen name="Notification" component={NotificationScreen} />
        <Stack.Screen name="AccountSecurity" component={AccountSecurityScreen} />
        <Stack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
        <Stack.Screen name="AppearanceSettings" component={AppearanceSettingsScreen} />
        <Stack.Screen name="Appearance" component={AppearanceSettingsScreen} />
        <Stack.Screen name="HelpSupport" component={HelpSupportScreen} />
        <Stack.Screen name="About" component={AboutScreen} />
        <Stack.Screen name="AboutFindIt" component={AboutScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AlertProvider>
        <UnreadProvider>
          <AppContent />
        </UnreadProvider>
      </AlertProvider>
    </ThemeProvider>
  );
}

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 12,
  },
  grabber: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginBottom: 4,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  sheetSubtitle: { fontSize: 13, color: '#64748B', marginTop: -6 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
  },
  optionIconLost: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: '#FEE2E2', alignItems: 'center', justifyContent: 'center',
  },
  optionIconFound: {
    width: 44, height: 44, borderRadius: 14,
    backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center',
  },
  optionTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 2 },
  optionDesc: { fontSize: 12, color: '#64748B', lineHeight: 16 },
  cancelBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    marginTop: 2,
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: '#64748B' },
});