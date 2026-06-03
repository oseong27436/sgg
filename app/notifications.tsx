import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  FlatList, Image, ActivityIndicator, RefreshControl,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';

interface Notification {
  id: string;
  actor_id: string;
  post_id: string;
  type: string;
  is_read: boolean;
  created_at: string;
  sgg_posts: {
    image_url: string;
  } | null;
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return '방금';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}일 전`;
  return new Date(iso).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchNotifications = useCallback(async () => {
    if (!user) { setLoading(false); return; }
    const { data } = await supabase
      .from('sgg_notifications')
      .select('*, sgg_posts(image_url)')
      .eq('recipient_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (data) setNotifications(data as Notification[]);
    setLoading(false);
  }, [user]);

  const markAllRead = useCallback(async () => {
    if (!user) return;
    await supabase
      .from('sgg_notifications')
      .update({ is_read: true })
      .eq('recipient_id', user.id)
      .eq('is_read', false);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }, [user]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // 화면 열리면 전부 읽음 처리
  useEffect(() => {
    if (notifications.some((n) => !n.is_read)) markAllRead();
  }, [notifications.length]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchNotifications();
    setRefreshing(false);
  }, [fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>알림</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
          <Ionicons name="close" size={24} color="#111" />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color="#FF4757" />
        </View>
      ) : !user ? (
        <View style={styles.center}>
          <Ionicons name="person-outline" size={56} color="#ddd" />
          <Text style={styles.emptyText}>로그인하면 알림을 받을 수 있어요</Text>
          <TouchableOpacity style={styles.loginBtn} onPress={() => { router.back(); router.push('/auth'); }}>
            <Text style={styles.loginBtnText}>로그인하기</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#FF4757" />}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.item, !item.is_read && styles.itemUnread]}
              activeOpacity={0.7}
              onPress={() => { router.back(); router.push(`/post/${item.post_id}`); }}
            >
              <View style={styles.iconWrap}>
                <Ionicons name="pencil" size={18} color="#FF4757" />
              </View>
              <View style={styles.itemBody}>
                <Text style={styles.itemText}>
                  누군가 내 낙서에 <Text style={styles.highlight}>덧칠</Text>했어요
                </Text>
                <Text style={styles.itemTime}>{timeAgo(item.created_at)}</Text>
              </View>
              {item.sgg_posts?.image_url && (
                <Image source={{ uri: item.sgg_posts.image_url }} style={styles.thumb} />
              )}
              {!item.is_read && <View style={styles.unreadDot} />}
            </TouchableOpacity>
          )}
          ListEmptyComponent={() => (
            <View style={styles.center}>
              <Ionicons name="notifications-outline" size={64} color="#ddd" />
              <Text style={styles.emptyText}>아직 알림이 없어요</Text>
              <Text style={styles.emptySubText}>누군가 덧칠하면 여기 뜰 거예요</Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 60 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  title: { fontSize: 20, fontWeight: '700', color: '#111' },
  closeBtn: { padding: 4 },

  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f8f8f8',
    backgroundColor: '#fff',
  },
  itemUnread: { backgroundColor: '#fff9f9' },
  iconWrap: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#fff0f1',
    alignItems: 'center', justifyContent: 'center',
  },
  itemBody: { flex: 1, gap: 3 },
  itemText: { fontSize: 14, color: '#333', lineHeight: 20 },
  highlight: { fontWeight: '700', color: '#FF4757' },
  itemTime: { fontSize: 12, color: '#aaa' },
  thumb: { width: 48, height: 48, borderRadius: 8, backgroundColor: '#eee' },
  unreadDot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: '#FF4757',
    position: 'absolute', top: 14, right: 20,
  },

  emptyText: { fontSize: 15, color: '#999', fontWeight: '600' },
  emptySubText: { fontSize: 13, color: '#ccc' },
  loginBtn: { backgroundColor: '#111', paddingHorizontal: 28, paddingVertical: 12, borderRadius: 24, marginTop: 4 },
  loginBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
});
