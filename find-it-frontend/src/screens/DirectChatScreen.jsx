import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, Image, TextInput, TouchableOpacity, ScrollView,
  StatusBar, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons, Feather } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { showCustomAlert } from '../context/AlertContext';
import { useTheme } from '../context/ThemeContext';
import {
  openOrCreateRoom, getPesanByRoom, sendPesanKeRoom, sendPesanGambarKeRoom,
  markRoomAsRead, getChatRoomsSaya, formatPhotoUrl,
  getKlaimSerahTerimaByBarang, uploadBuktiSerahTerima, selesaikanKlaim,
} from '../services/finditService';
import UserProfileAvatar from '../components/UserProfileAvatar';
import MessageStatusIcon from '../components/MessageStatusIcon';
import { useUnread } from '../context/UnreadContext';
import { pickImageWithActionSheet } from '../utils/pickImage';

const POLL_MS = 2000; // pesan baru & perubahan read (centang biru) maksimal 2 detik

export default function DirectChatScreen({ navigation, route }) {
  const { isDark, colors } = useTheme();
  const { refreshUnread } = useUnread();

  useEffect(() => {
    return () => { refreshUnread(); };
  }, [refreshUnread]);

  const {
    id_room: paramRoomId,
    id_barang: paramBarangId,
    id_penerima: paramPenerimaId,
    nama_penerima: paramNamaPenerima,
    item,
  } = route?.params || {};

  const [idRoom, setIdRoom] = useState(paramRoomId || null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [currentUserName, setCurrentUserName] = useState('');
  const [message, setMessage] = useState('');
  const [messagesList, setMessagesList] = useState([]);
  const [roomData, setRoomData] = useState(null);
  const [lawanInfo, setLawanInfo] = useState(null);
  const [loadingRoom, setLoadingRoom] = useState(!paramRoomId);
  const [sending, setSending] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState([]);
  const scrollViewRef = useRef();
  const [serahTerima, setSerahTerima] = useState(null);
  const [popupSerahTerimaShown, setPopupSerahTerimaShown] = useState(false);
  const [showUploadBukti, setShowUploadBukti] = useState(false);
  const [buktiAsset, setBuktiAsset] = useState(null);
  const [uploadingBukti, setUploadingBukti] = useState(false);
  const [menyelesaikan, setMenyelesaikan] = useState(false);

  const activeItem = item || {
    id_barang: paramBarangId,
    judul: 'Laporan Barang',
    lokasi: 'UINSA',
    status: 'Ditemukan',
    foto_utama: null,
    nama_pengunggah: paramNamaPenerima,
  };

  const recipientName = paramNamaPenerima || lawanInfo?.nama || activeItem.nama_pengunggah || 'Pengguna';

  useEffect(() => {
    if (!idRoom) return;
    let mounted = true;
    (async () => {
      try {
        const rooms = await getChatRoomsSaya();
        const r = Array.isArray(rooms) ? rooms.find((x) => Number(x.id_room) === Number(idRoom)) : null;
        if (mounted && r) {
          setLawanInfo({ nama: r.nama_lawan, foto: formatPhotoUrl(r.foto_lawan) });
        }
      } catch (e) {}
    })();
    return () => { mounted = false; };
  }, [idRoom]);

  useEffect(() => {
    const loadUser = async () => {
      try {
        const saved = await AsyncStorage.getItem('user_data');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.id_user) setCurrentUserId(parsed.id_user);
          if (parsed.nama) setCurrentUserName(parsed.nama);
        }
      } catch (e) {}
    };
    loadUser();
  }, []);

  
  // ============ REVISI #6: SERAH TERIMA ============
  const fetchSerahTerima = async () => {
    if (!activeItem?.id_barang || !currentUserId) return;
    try {
      const res = await getKlaimSerahTerimaByBarang(activeItem.id_barang);
      setSerahTerima(res?.klaim || null);
    } catch (e) {}
  };

  useEffect(() => {
    fetchSerahTerima();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem.id_barang, currentUserId]);

  useEffect(() => {
    if (serahTerima && serahTerima.status_klaim === 'Diterima' && !popupSerahTerimaShown) {
      setPopupSerahTerimaShown(true);
      showCustomAlert({
        title: 'Konfirmasi Serah Terima',
        message: 'Apakah sudah melakukan serah terima?',
        type: 'info',
        buttons: [
          { text: 'Belum', style: 'cancel' },
          { text: 'Sudah', style: 'default', onPress: () => setShowUploadBukti(true) },
        ],
      });
    }
  }, [serahTerima, popupSerahTerimaShown]);

  const handleUploadBukti = async () => {
    if (!buktiAsset || !serahTerima) return;
    setUploadingBukti(true);
    try {
      const formData = new FormData();
      const ext = buktiAsset.uri.split('.').pop()?.toLowerCase() || 'jpg';
      const mime = buktiAsset.mimeType || `image/${ext === 'jpg' ? 'jpeg' : ext}`;
      formData.append('bukti_serah_terima', {
        uri: Platform.OS === 'android' ? buktiAsset.uri : buktiAsset.uri.replace('file://', ''),
        name: buktiAsset.fileName || `serah_terima_${Date.now()}.${ext}`,
        type: mime,
      });
      await uploadBuktiSerahTerima(serahTerima.id_klaim, formData);
      setShowUploadBukti(false);
      setBuktiAsset(null);
      showCustomAlert({
        title: 'Bukti Terunggah',
        message: serahTerima.saya_pelapor
          ? 'Silakan tekan tombol Selesaikan untuk menutup serah terima.'
          : 'Bukti tersimpan. Menunggu pemilik barang menyelesaikan serah terima.',
        type: 'success',
      });
      await fetchSerahTerima();
    } catch (e) {
      showCustomAlert({ title: 'Gagal Mengunggah Bukti', message: e?.response?.data?.message || e?.message || 'Coba lagi.', type: 'error' });
    } finally {
      setUploadingBukti(false);
    }
  };

  const handleSelesaikan = () => {
    if (!serahTerima) return;
    showCustomAlert({
      title: 'Selesaikan Serah Terima?',
      message: 'Status klaim akan menjadi Selesai dan percakapan ini ditutup. Riwayat pesan tetap tersimpan.',
      type: 'warning',
      buttons: [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Selesaikan',
          style: 'default',
          onPress: async () => {
            setMenyelesaikan(true);
            try {
              await selesaikanKlaim(serahTerima.id_klaim);
              showCustomAlert({ title: 'Serah Terima Selesai', message: 'Klaim ditandai Selesai. Terima kasih sudah menggunakan FindIt!', type: 'success' });
              await fetchSerahTerima();
              await fetchMessages();
            } catch (e) {
              showCustomAlert({ title: 'Gagal Menyelesaikan', message: e?.response?.data?.message || e?.message || 'Coba lagi.', type: 'error' });
            } finally {
              setMenyelesaikan(false);
            }
          },
        },
      ],
    });
  };

  useEffect(() => {
    if (idRoom || !paramBarangId || !paramPenerimaId) return;
    const initRoom = async () => {
      try {
        const res = await openOrCreateRoom(paramBarangId, paramPenerimaId);
        if (res?.room?.id_room) setIdRoom(res.room.id_room);
      } catch (err) {
        showCustomAlert({ title: 'Gagal Membuka Chat', message: err?.response?.data?.message || 'Tidak dapat membuka room chat.', type: 'error' });
      } finally {
        setLoadingRoom(false);
      }
    };
    initRoom();
  }, [paramBarangId, paramPenerimaId, idRoom]);

  const fetchMessages = async () => {
    if (!idRoom) return;
    try {
      const res = await getPesanByRoom(idRoom);
      if (res?.pesan && Array.isArray(res.pesan)) {
        setMessagesList(res.pesan);
        setRoomData(res.room);
        markRoomAsRead(idRoom).catch(() => {});

        // Sinkronisasi optimistic: hapus yang sudah masuk DB, PERTAHANKAN yang failed untuk retry
        setOptimisticMessages((prev) =>
          prev.filter((opt) => {
            if (opt.status === 'failed') return true;
            const match = res.pesan.find(db =>
              db.id_pengirim === currentUserId &&
              db.isi_pesan === opt.isi_pesan &&
              Math.abs(new Date(db.sent_at) - new Date(opt.sent_at)) < 3000
            );
            return !match;
          })
        );
      }
    } catch (err) {
      console.log('Fetch messages error:', err?.message);
    }
  };

  // Polling 2 detik: pesan baru & perubahan centang (abu -> biru) maksimal 2 detik
  useEffect(() => {
    if (!idRoom || !currentUserId) return;
    fetchMessages();
    const interval = setInterval(fetchMessages, POLL_MS);
    return () => clearInterval(interval);
  }, [idRoom, currentUserId]);

  // Refresh INSTAN saat push masuk (tidak menunggu tick polling berikutnya)
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener(() => {
      fetchMessages();
    });
    return () => sub.remove();
  }, [idRoom, currentUserId]);

  useEffect(() => {
    const totalMessages = messagesList.length + optimisticMessages.length;
    if (totalMessages > 0 && scrollViewRef.current) {
      setTimeout(() => scrollViewRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messagesList.length, optimisticMessages.length]);

  const handleSendMessage = async () => {
    if (!message.trim() || !idRoom || sending) return;
    const textToSend = message.trim();
    setMessage('');
    setSending(true);

    const tempId = `temp_${Date.now()}`;
    const optimisticMsg = {
      id_pesan: tempId,
      id_pengirim: currentUserId,
      tipe_pesan: 'teks',
      isi_pesan: textToSend,
      sent_at: new Date().toISOString(),
      read_at: null,
      is_deleted: 0,
      nama_pengirim: currentUserName,
      milik_saya: 1,
      status: 'pending',
    };

    setOptimisticMessages((prev) => [...prev, optimisticMsg]);

    try {
      await sendPesanKeRoom(idRoom, textToSend, 'teks');
      await fetchMessages();
    } catch (err) {
      setOptimisticMessages((prev) =>
        prev.map(m => m.id_pesan === tempId ? { ...m, status: 'failed' } : m)
      );
      showCustomAlert({ title: 'Gagal Mengirim', message: 'Pesan belum terkirim. Periksa koneksi.', type: 'warning' });
    } finally {
      setSending(false);
    }
  };

  const handleRetryMessage = async (optimisticMsg) => {
    setOptimisticMessages((prev) =>
      prev.map(m => m.id_pesan === optimisticMsg.id_pesan ? { ...m, status: 'pending' } : m)
    );

    try {
      if (optimisticMsg.tipe_pesan === 'teks') {
        await sendPesanKeRoom(idRoom, optimisticMsg.isi_pesan, 'teks');
      } else if (optimisticMsg.tipe_pesan === 'gambar' && optimisticMsg.attachment_url) {
        await sendPesanGambarKeRoom(idRoom, { uri: optimisticMsg.attachment_url }, '');
      }
      await fetchMessages();
    } catch (err) {
      setOptimisticMessages((prev) =>
        prev.map(m => m.id_pesan === optimisticMsg.id_pesan ? { ...m, status: 'failed' } : m)
      );
      showCustomAlert({ title: 'Gagal Mengirim', message: 'Pesan tetap belum terkirim.', type: 'warning' });
    }
  };

  const handlePickAttachment = async () => {
    if (!idRoom) return;
    const asset = await pickImageWithActionSheet({ title: 'Kirim Gambar', allowCamera: true });
    if (!asset) return;
    setSending(true);

    const tempId = `temp_img_${Date.now()}`;
    const optimisticMsg = {
      id_pesan: tempId,
      id_pengirim: currentUserId,
      tipe_pesan: 'gambar',
      isi_pesan: '[Gambar]',
      attachment_url: asset.uri,
      sent_at: new Date().toISOString(),
      milik_saya: 1,
      status: 'pending',
    };

    setOptimisticMessages((prev) => [...prev, optimisticMsg]);

    try {
      await sendPesanGambarKeRoom(idRoom, asset, '');
      await fetchMessages();
    } catch (err) {
      setOptimisticMessages((prev) =>
        prev.map(m => m.id_pesan === tempId ? { ...m, status: 'failed' } : m)
      );
      showCustomAlert({ title: 'Gagal Mengirim Gambar', message: err?.response?.data?.message || 'Gambar gagal dikirim.', type: 'warning' });
    } finally {
      setSending(false);
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return '';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  if (loadingRoom) {
    return (
      <View style={[styles.container, isDark && { backgroundColor: colors.background }, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#10B981" />
        <Text style={{ marginTop: 12, color: isDark ? colors.textSecondary : '#64748B' }}>Membuka percakapan...</Text>
      </View>
    );
  }

  const statusRoomAktif = roomData?.status_room === 'Aktif' || !roomData?.status_room;

  const renderStatusIcon = (msg) => {
    const isMe = msg.id_pengirim === currentUserId || msg.milik_saya === 1;
    if (!isMe) return null;
    if (msg.status) {
      return <MessageStatusIcon status={msg.status} size={14} />;
    }
    if (msg.read_at) {
      return <MessageStatusIcon status="read" size={14} />;
    }
    return <MessageStatusIcon status="sent" size={14} />;
  };

  return (
    <SafeAreaView style={[styles.container, isDark && { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={isDark ? colors.card : '#FFFFFF'} />
      <View style={[styles.header, isDark && { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={styles.headerLeft}>
          <TouchableOpacity style={[styles.backButton, isDark && { backgroundColor: '#334155' }]} onPress={() => navigation?.goBack?.()}>
            <Ionicons name="arrow-back" size={20} color={isDark ? colors.text : '#0F172A'} />
          </TouchableOpacity>
          <View style={styles.userProfile}>
            <UserProfileAvatar uri={lawanInfo?.foto || null} name={recipientName} size={40} />
            <View>
              <Text style={[styles.userName, isDark && { color: colors.text }]}>{recipientName}</Text>
              <View style={styles.statusRow}>
                <View style={styles.onlineDot} />
                <Text style={styles.statusText}>
                  {roomData?.status_room === 'Selesai' ? 'Selesai' : roomData?.status_room === 'Dibekukan' ? 'Dibekukan' : 'Online'}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView ref={scrollViewRef} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <TouchableOpacity
            style={[styles.itemCard, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('DetailItem', { id_barang: activeItem.id_barang, item: activeItem })}
          >
            <Image
              source={{ uri: formatPhotoUrl(activeItem.foto_utama || activeItem.foto_url) || 'https://via.placeholder.com/200' }}
              style={styles.itemImage}
            />
            <View style={styles.itemInfo}>
              <Text style={styles.itemSubtitle}>
                {activeItem.status === 'Ditemukan' ? 'Laporan Penemuan' : activeItem.status === 'Dikembalikan' ? 'Laporan Selesai' : 'Laporan Kehilangan'}
              </Text>
              <Text style={[styles.itemTitle, isDark && { color: colors.text }]}>{activeItem.judul}</Text>
              <Text style={styles.itemMeta}>{activeItem.lokasi}</Text>
            </View>
          </TouchableOpacity>

          {serahTerima && serahTerima.status_klaim === 'Diterima' && (
            <View style={[styles.serahTerimaCard, isDark && { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.serahTerimaHeadRow}>
                <Ionicons name="hand-left-outline" size={18} color="#047857" />
                <Text style={[styles.serahTerimaTitle, isDark && { color: colors.text }]} numberOfLines={2}>
                  {serahTerima.bukti_serah_terima
                    ? (serahTerima.saya_pelapor
                        ? 'Bukti serah terima sudah diunggah. Selesaikan serah terima.'
                        : 'Bukti sudah diunggah. Menunggu pemilik barang menyelesaikan.')
                    : 'Apakah sudah melakukan serah terima?'}
                </Text>
              </View>
              {!serahTerima.bukti_serah_terima && !showUploadBukti && (
                <View style={styles.serahTerimaBtnRow}>
                  <TouchableOpacity style={styles.serahTerimaBtnPrimary} onPress={() => setShowUploadBukti(true)}>
                    <Text style={styles.serahTerimaBtnPrimaryText}>Sudah</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.serahTerimaBtnGhost} onPress={() => setShowUploadBukti(false)}>
                    <Text style={styles.serahTerimaBtnGhostText}>Belum</Text>
                  </TouchableOpacity>
                </View>
              )}
              {showUploadBukti && !serahTerima.bukti_serah_terima && (
                <View style={styles.serahTerimaUploadBox}>
                  <TouchableOpacity
                    style={styles.serahTerimaPickBtn}
                    onPress={async () => {
                      const asset = await pickImageWithActionSheet({ title: 'Foto Bukti Serah Terima' });
                      if (asset) setBuktiAsset(asset);
                    }}
                  >
                    <Feather name="camera" size={16} color="#047857" />
                    <Text style={styles.serahTerimaPickText}>{buktiAsset ? 'Ganti Foto Bukti' : 'Pilih Foto Bukti'}</Text>
                  </TouchableOpacity>
                  {buktiAsset ? <Image source={{ uri: buktiAsset.uri }} style={styles.serahTerimaPreview} /> : null}
                  <TouchableOpacity
                    style={[styles.serahTerimaUploadBtn, (!buktiAsset || uploadingBukti) && { opacity: 0.5 }]}
                    disabled={!buktiAsset || uploadingBukti}
                    onPress={handleUploadBukti}
                  >
                    {uploadingBukti ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.serahTerimaUploadText}>Unggah Bukti</Text>}
                  </TouchableOpacity>
                </View>
              )}
              {serahTerima.bukti_serah_terima ? (
                <Image source={{ uri: formatPhotoUrl(serahTerima.bukti_serah_terima) }} style={styles.serahTerimaBuktiImg} />
              ) : null}
              {serahTerima.bukti_serah_terima && serahTerima.saya_pelapor ? (
                <TouchableOpacity
                  style={[styles.serahTerimaFinishBtn, menyelesaikan && { opacity: 0.6 }]}
                  disabled={menyelesaikan}
                  onPress={handleSelesaikan}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
                  <Text style={styles.serahTerimaFinishText}>Selesaikan</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          )}
          {serahTerima && serahTerima.status_klaim === 'Selesai' && (
            <View style={[styles.serahTerimaDoneCard, isDark && { backgroundColor: '#064E3B' }]}>
              <Ionicons name="checkmark-circle" size={18} color="#34D399" />
              <Text style={[styles.serahTerimaDoneText, isDark && { color: '#A7F3D0' }]}>Serah terima selesai. Klaim ditutup.</Text>
            </View>
          )}

          {messagesList.length === 0 && optimisticMessages.length === 0 ? (
            <View style={styles.emptyChatBox}>
              <Ionicons name="chatbubbles-outline" size={36} color="#CBD5E1" />
              <Text style={[styles.emptyChatTitle, isDark && { color: colors.textSecondary }]}>Belum ada riwayat pesan</Text>
              <Text style={[styles.emptyChatSubtitle, isDark && { color: colors.textSecondary }]}>
                Kirim pesan pertama kamu kepada {recipientName} mengenai laporan ini.
              </Text>
            </View>
          ) : (
            <>
              {messagesList.map((msg) => {
                const isMe = msg.id_pengirim === currentUserId || msg.milik_saya === 1;
                const isDeleted = msg.is_deleted === 1;
                return (
                  <View
                    key={msg.id_pesan}
                    style={[styles.messageBubble, isMe ? styles.senderBubble : [styles.receiverBubble, isDark && { backgroundColor: colors.card, borderColor: colors.border }]]}
                  >
                    {msg.tipe_pesan === 'gambar' && msg.attachment_url && !isDeleted && (
                      <Image
                        source={{ uri: formatPhotoUrl(msg.attachment_url) }}
                        style={{ width: 200, height: 150, borderRadius: 10, marginBottom: 6 }}
                        resizeMode="cover"
                      />
                    )}
                    {isDeleted ? (
                      <Text style={{ fontStyle: 'italic', color: '#94A3B8' }}>🚫 Pesan telah dihapus</Text>
                    ) : (
                      <Text style={isMe ? styles.senderText : [styles.receiverText, isDark && { color: colors.text }]}>
                        {msg.isi_pesan}
                      </Text>
                    )}
                    <View style={styles.timeCheckRow}>
                      <Text style={isMe ? styles.senderTime : [styles.receiverTime, isDark && { color: colors.textSecondary }]}>
                        {formatTime(msg.sent_at)}
                      </Text>
                      {renderStatusIcon(msg)}
                    </View>
                  </View>
                );
              })}

              {optimisticMessages.map((msg) => {
                return (
                  <TouchableOpacity
                    key={msg.id_pesan}
                    style={[styles.messageBubble, styles.senderBubble]}
                    activeOpacity={0.9}
                    onPress={() => msg.status === 'failed' && handleRetryMessage(msg)}
                    disabled={msg.status !== 'failed'}
                  >
                    {msg.tipe_pesan === 'gambar' && msg.attachment_url && (
                      <Image
                        source={{ uri: msg.attachment_url }}
                        style={{ width: 200, height: 150, borderRadius: 10, marginBottom: 6, opacity: msg.status === 'failed' ? 0.5 : 1 }}
                        resizeMode="cover"
                      />
                    )}
                    <Text style={styles.senderText}>{msg.isi_pesan}</Text>
                    <View style={styles.timeCheckRow}>
                      <Text style={styles.senderTime}>{formatTime(msg.sent_at)}</Text>
                      {renderStatusIcon(msg)}
                      {msg.status === 'failed' && (
                        <Text style={styles.retryText}>Coba lagi</Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </>
          )}
        </ScrollView>

        <View style={[styles.bottomContainer, isDark && { backgroundColor: colors.card, borderTopColor: colors.border }]}>
          {!statusRoomAktif ? (
            <View style={styles.disabledBar}>
              <Text style={{ color: '#64748B', fontSize: 13 }}>
                Room ini {roomData?.status_room === 'Selesai' ? 'telah selesai' : 'sedang dibekukan'}.
              </Text>
            </View>
          ) : (
            <View style={styles.inputBar}>
              <TouchableOpacity style={styles.attachmentButton} onPress={handlePickAttachment}>
                <Feather name="paperclip" size={20} color="#64748B" />
              </TouchableOpacity>
              <TextInput
                style={[styles.chatInput, isDark && { backgroundColor: '#334155', color: colors.text }]}
                placeholder="Ketik pesanmu disini..."
                placeholderTextColor="#94A3B8"
                value={message}
                onChangeText={setMessage}
                onSubmitEditing={handleSendMessage}
                editable={!sending}
              />
              <TouchableOpacity
                style={[styles.sendButton, sending && { opacity: 0.5 }]}
                activeOpacity={0.85}
                onPress={handleSendMessage}
                disabled={sending || !message.trim()}
              >
                {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="send" size={16} color="#FFFFFF" />}
              </TouchableOpacity>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  userProfile: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  userName: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  onlineDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  statusText: { fontSize: 12, color: '#10B981', fontWeight: '500' },
  scrollContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 20 },
  itemCard: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', marginBottom: 12 },
  itemImage: { width: 60, height: 60, borderRadius: 10, marginRight: 12 },
  itemInfo: { flex: 1 },
  itemSubtitle: { fontSize: 12, color: '#047857', fontWeight: '600', marginBottom: 2 },
  itemTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 2 },
  itemMeta: { fontSize: 12, color: '#64748B' },
  emptyChatBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 36, paddingHorizontal: 20, gap: 8 },
  emptyChatTitle: { fontSize: 14, fontWeight: '700', color: '#64748B' },
  emptyChatSubtitle: { fontSize: 12, color: '#94A3B8', textAlign: 'center', lineHeight: 18 },
  messageBubble: { maxWidth: '82%', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12 },
  senderBubble: { alignSelf: 'flex-end', backgroundColor: '#10B981', borderBottomRightRadius: 2 },
  receiverBubble: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F1F5F9', borderBottomLeftRadius: 2 },
  senderText: { color: '#FFFFFF', fontSize: 14 },
  receiverText: { color: '#0F172A', fontSize: 14 },
  timeCheckRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 4 },
  senderTime: { fontSize: 10, color: '#E6F4EA' },
  receiverTime: { fontSize: 10, color: '#94A3B8' },
  retryText: { fontSize: 10, color: '#FEF2F2', fontWeight: '600', textDecorationLine: 'underline' },
  bottomContainer: { backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingHorizontal: 16, paddingVertical: 12 },
  disabledBar: { alignItems: 'center', paddingVertical: 8 },
  inputBar: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  attachmentButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center' },
  chatInput: { flex: 1, backgroundColor: '#F1F5F9', borderRadius: 999, paddingHorizontal: 16, height: 42, fontSize: 14, color: '#0F172A' },
  sendButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#10B981', alignItems: 'center', justifyContent: 'center' },
  serahTerimaCard: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: 16, padding: 12, marginBottom: 12, gap: 10 },
  serahTerimaHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  serahTerimaTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: '#047857' },
  serahTerimaBtnRow: { flexDirection: 'row', gap: 8 },
  serahTerimaBtnPrimary: { backgroundColor: '#10B981', paddingHorizontal: 18, paddingVertical: 8, borderRadius: 999 },
  serahTerimaBtnPrimaryText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  serahTerimaBtnGhost: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#A7F3D0' },
  serahTerimaBtnGhostText: { color: '#047857', fontSize: 13, fontWeight: '600' },
  serahTerimaUploadBox: { gap: 8 },
  serahTerimaPickBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#A7F3D0', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  serahTerimaPickText: { color: '#047857', fontSize: 12, fontWeight: '600' },
  serahTerimaPreview: { width: 120, height: 90, borderRadius: 10 },
  serahTerimaUploadBtn: { backgroundColor: '#10B981', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, borderRadius: 999 },
  serahTerimaUploadText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  serahTerimaBuktiImg: { width: 140, height: 105, borderRadius: 10 },
  serahTerimaFinishBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#047857', paddingVertical: 10, borderRadius: 999 },
  serahTerimaFinishText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  serahTerimaDoneCard: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#D1FAE5', borderRadius: 16, padding: 12, marginBottom: 12 },
  serahTerimaDoneText: { fontSize: 12, fontWeight: '600', color: '#047857' },
});