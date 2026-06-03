import { useEffect, useState, useMemo } from 'react';
import {
  StyleSheet, View, Text, TouchableOpacity,
  FlatList, Image, ActivityIndicator, Dimensions,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { usePosts } from '../../hooks/usePosts';
import { Post } from '../../types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const ITEM_SIZE = (SCREEN_WIDTH - 4) / 3;

type FilterTab = '전체' | '낙서 있음' | '날짜순';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { user, signOut, loading: authLoading } = useAuth();
  const { posts, loading, fetchMyPosts } = usePosts();
  const [activeFilter, setActiveFilter] = useState<FilterTab>('전체');

  useEffect(() => {
    if (user) fetchMyPosts(user.id);
  }, [user]);

  const filtered = useMemo<Post[]>(() => {
    if (activeFilter === '낙서 있음') return posts.filter(p => p.doodle_count > 0);
    if (activeFilter === '날짜순') return [...posts].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return posts;
  }, [posts, activeFilter]);

  if (authLoading) {
    return <View style={styles.center}><ActivityIndicator color="#FF4757" /></View>;
  }

  if (!user) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Ionicons name="person-circle-outline" size={80} color="#ddd" />
        <Text style={styles.loginMessage}>로그인하면 낙서를 올릴 수 있어요</Text>
        <TouchableOpacity style={styles.loginBtn} onPress={() => router.push('/auth')}>
          <Text style={styles.loginBtnText}>로그인 / 회원가입</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* 헤더 */}
      <View style={styles.header}>
        <View>
          <Text style={styles.email}>{user.email}</Text>
          <Text style={styles.postCount}>낙서 {posts.length}개</Text>
        </View>
        <TouchableOpacity onPress={signOut} style={styles.signOutBtn}>
          <Ionicons name="log-out-outline" size={22} color="#999" />
        </TouchableOpacity>
      </View>

      {/* 필터 탭 */}
      <View style={styles.filterBar}>
        {(['전체', '낙서 있음', '날짜순'] as FilterTab[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            onPress={() => setActiveFilter(tab)}
            style={[styles.filterBtn, activeFilter === tab && styles.filterBtnActive]}
          >
            <Text style={[styles.filterLabel, activeFilter === tab && styles.filterLabelActive]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color="#FF4757" /></View>
      ) : (
        <FlatList
          data={filtered}
          numColumns={3}
          keyExtractor={(item) => item.id}
          ItemSeparatorComponent={() => <View style={{ height: 2 }} />}
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => router.push(`/post/${item.id}`)}
              style={styles.gridItem}
            >
              <Image source={{ uri: item.image_url }} style={styles.gridImage} />
              {item.doodle_count > 0 && (
                <View style={styles.badge}>
                  <Ionicons name="pencil" size={10} color="#fff" />
                  <Text style={styles.badgeText}>{item.doodle_count}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
          ListEmptyComponent={() => (
            <View style={styles.empty}>
              <Ionicons name="image-outline" size={60} color="#ddd" />
              <Text style={styles.emptyText}>
                {activeFilter === '낙서 있음' ? '낙서가 달린 게시물이 없어요' : '아직 올린 낙서가 없어요'}
              </Text>
            </View>
          )}
          columnWrapperStyle={{ gap: 2 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1, borderBottomColor: '#f0f0f0',
  },
  email: { fontSize: 15, fontWeight: '600', color: '#333' },
  postCount: { fontSize: 13, color: '#999', marginTop: 2 },
  signOutBtn: { padding: 8 },

  /* 필터 탭 */
  filterBar: {
    flexDirection: 'row', gap: 8,
    paddingHorizontal: 20, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: '#f5f5f5',
  },
  filterBtn: {
    paddingHorizontal: 16, paddingVertical: 7,
    borderRadius: 20, borderWidth: 1.5, borderColor: '#e8e8e8',
    backgroundColor: '#fff',
  },
  filterBtnActive: { backgroundColor: '#111', borderColor: '#111' },
  filterLabel: { fontSize: 13, fontWeight: '600', color: '#888' },
  filterLabelActive: { color: '#fff' },

  gridItem: { width: ITEM_SIZE, height: ITEM_SIZE },
  gridImage: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute', bottom: 6, right: 6,
    backgroundColor: '#FF4757', borderRadius: 10,
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 5, paddingVertical: 2, gap: 2,
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },

  loginMessage: { fontSize: 16, color: '#666', textAlign: 'center' },
  loginBtn: { backgroundColor: '#FF4757', paddingHorizontal: 32, paddingVertical: 14, borderRadius: 28 },
  loginBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12 },
  emptyText: { fontSize: 14, color: '#999' },
});
