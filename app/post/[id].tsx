import { useEffect, useState } from 'react';
import {
  StyleSheet, View, Image, Text, TouchableOpacity,
  ActivityIndicator, Alert, Dimensions, ScrollView,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { Post, DoodleLog } from '../../types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function PostDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [post, setPost] = useState<Post | null>(null);
  const [logs, setLogs] = useState<DoodleLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchPost(); }, [id]);

  const fetchPost = async () => {
    setLoading(true);
    const [{ data: postData }, { data: logData }] = await Promise.all([
      supabase.from('sgg_posts').select('*').eq('id', id).single(),
      supabase.from('sgg_doodle_logs').select('*').eq('post_id', id).order('created_at'),
    ]);
    if (postData) setPost(postData);
    if (logData) setLogs(logData);
    setLoading(false);
  };

  const handleDelete = () => {
    Alert.alert('낙서 삭제', '이 낙서를 삭제할까요? 되돌릴 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제', style: 'destructive',
        onPress: async () => {
          await supabase.from('sgg_posts').delete().eq('id', id);
          router.back();
        },
      },
    ]);
  };

  const handleAddDoodle = () => {
    if (!user) {
      Alert.alert('로그인 필요', '낙서를 추가하려면 로그인이 필요합니다.', [
        { text: '취소' },
        { text: '로그인', onPress: () => router.push('/auth') },
      ]);
      return;
    }
    router.push({ pathname: '/editor', params: { imageUri: post!.image_url, postId: id } });
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator color="#FF4757" size="large" /></View>;
  }

  if (!post) {
    return <View style={styles.center}><Text>게시물을 찾을 수 없습니다.</Text></View>;
  }

  // 타임라인: 원본 / 내가 참여한 시점 / 현재
  const myLog = user ? logs.find(l => l.user_id === user.id && l.image_url) : null;
  const showTimeline = post.original_image_url || myLog;

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>

        {/* 뒤로가기 헤더 */}
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={24} color="#111" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>낙서 보기</Text>
          {user?.id === post?.user_id ? (
            <TouchableOpacity style={styles.backBtn} onPress={handleDelete}>
              <Ionicons name="trash-outline" size={22} color="#FF4757" />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        {/* 메인 이미지 */}
        <Image source={{ uri: post.image_url }} style={styles.image} resizeMode="cover" />

        {/* 메타 정보 */}
        <View style={styles.meta}>
          <View style={styles.metaLeft}>
            <View style={styles.metaRow}>
              <Ionicons name="pencil" size={14} color="#FF4757" />
              <Text style={styles.metaCount}>낙서 {post.doodle_count}개</Text>
            </View>
            {post.doodle_count > 0 && (
              <Text style={styles.metaActive}>{post.doodle_count}명이 함께 덧칠 중</Text>
            )}
          </View>
          <Text style={styles.metaDate}>{new Date(post.created_at).toLocaleDateString('ko-KR')}</Text>
        </View>

        {/* 타임라인 섹션 */}
        {showTimeline && (
          <View style={styles.timeline}>
            <Text style={styles.timelineTitle}>낙서의 역사</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.timelineScroll}>

              {/* 처음 생성 */}
              <View style={styles.timelineItem}>
                <View style={styles.timelineBadge}>
                  <Text style={styles.timelineBadgeText}>처음</Text>
                </View>
                <Image
                  source={{ uri: post.original_image_url || post.image_url }}
                  style={styles.timelineImage}
                  resizeMode="cover"
                />
                <Text style={styles.timelineLabel}>처음 생성</Text>
              </View>

              {/* 내가 참여한 시점 */}
              {myLog?.image_url && (
                <>
                  <View style={styles.timelineArrow}>
                    <Ionicons name="arrow-forward" size={18} color="#ddd" />
                  </View>
                  <View style={styles.timelineItem}>
                    <View style={[styles.timelineBadge, styles.timelineBadgeMine]}>
                      <Text style={[styles.timelineBadgeText, { color: '#fff' }]}>내 낙서</Text>
                    </View>
                    <Image source={{ uri: myLog.image_url }} style={[styles.timelineImage, styles.timelineImageMine]} resizeMode="cover" />
                    <Text style={styles.timelineLabel}>내가 참여한 시점</Text>
                  </View>
                </>
              )}

              {/* 현재 상태 */}
              {post.original_image_url !== post.image_url && (
                <>
                  <View style={styles.timelineArrow}>
                    <Ionicons name="arrow-forward" size={18} color="#ddd" />
                  </View>
                  <View style={styles.timelineItem}>
                    <View style={[styles.timelineBadge, styles.timelineBadgeCurrent]}>
                      <Text style={[styles.timelineBadgeText, { color: '#fff' }]}>현재</Text>
                    </View>
                    <Image source={{ uri: post.image_url }} style={styles.timelineImage} resizeMode="cover" />
                    <Text style={styles.timelineLabel}>현재 상태</Text>
                  </View>
                </>
              )}

            </ScrollView>
          </View>
        )}

        {/* 참여자 목록 */}
        {logs.length > 0 && (
          <View style={styles.participants}>
            <Text style={styles.sectionTitle}>낙서한 사람들</Text>
            {logs.map((item, index) => (
              <View key={item.id} style={styles.logItem}>
                <View style={styles.logAvatar}>
                  <Text style={styles.logAvatarText}>{index + 1}</Text>
                </View>
                <View>
                  <Text style={styles.logUser}>익명 낙서러</Text>
                  <Text style={styles.logDate}>{new Date(item.created_at).toLocaleString('ko-KR')}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {logs.length === 0 && (
          <Text style={styles.emptyText}>아직 낙서가 없어요. 첫 번째로 낙서해보세요!</Text>
        )}
      </ScrollView>

      {/* 덧칠하기 CTA */}
      <View style={[styles.ctaContainer, { paddingBottom: insets.bottom + 12 }]}>
        {post.doodle_count > 0 && (
          <Text style={styles.ctaSubText}>🎨 {post.doodle_count}명이 함께 덧칠 중</Text>
        )}
        <TouchableOpacity style={styles.ctaBtn} onPress={handleAddDoodle} activeOpacity={0.85}>
          <Text style={styles.ctaBtnText}>✏️ 덧칠하기</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 12,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#111' },

  image: { width: SCREEN_WIDTH, height: SCREEN_WIDTH },

  meta: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#f0f0f0',
  },
  metaLeft: { gap: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaCount: { fontSize: 14, color: '#FF4757', fontWeight: '700' },
  metaActive: { fontSize: 12, color: '#999' },
  metaDate: { fontSize: 12, color: '#bbb' },

  /* 타임라인 */
  timeline: { paddingTop: 20, paddingBottom: 8 },
  timelineTitle: { fontSize: 15, fontWeight: '700', color: '#111', paddingHorizontal: 20, marginBottom: 14 },
  timelineScroll: { paddingHorizontal: 20, alignItems: 'flex-start', gap: 8 },
  timelineItem: { alignItems: 'center', gap: 8 },
  timelineArrow: { alignSelf: 'center', paddingHorizontal: 4, marginTop: 20 },
  timelineImage: {
    width: (SCREEN_WIDTH - 80) / 3,
    height: (SCREEN_WIDTH - 80) / 3,
    borderRadius: 12, backgroundColor: '#eee',
    borderWidth: 2, borderColor: 'transparent',
  },
  timelineImageMine: { borderColor: '#FF4757' },
  timelineLabel: { fontSize: 11, color: '#999', textAlign: 'center' },
  timelineBadge: {
    backgroundColor: '#f0f0f0', borderRadius: 10,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  timelineBadgeMine: { backgroundColor: '#FF4757' },
  timelineBadgeCurrent: { backgroundColor: '#111' },
  timelineBadgeText: { fontSize: 11, fontWeight: '700', color: '#555' },

  /* 참여자 */
  participants: { paddingTop: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#333', paddingHorizontal: 20, paddingVertical: 12 },
  logItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 10, gap: 12 },
  logAvatar: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: '#FFE5E8', alignItems: 'center', justifyContent: 'center',
  },
  logAvatarText: { color: '#FF4757', fontWeight: '700', fontSize: 14 },
  logUser: { fontSize: 14, fontWeight: '600', color: '#333' },
  logDate: { fontSize: 12, color: '#999', marginTop: 2 },
  emptyText: { textAlign: 'center', color: '#999', padding: 32, fontSize: 14 },

  /* CTA */
  ctaContainer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#fff', paddingHorizontal: 20, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: '#f5f5f5', gap: 6,
  },
  ctaSubText: { fontSize: 13, color: '#888', textAlign: 'center' },
  ctaBtn: {
    backgroundColor: '#111', borderRadius: 16, height: 54,
    alignItems: 'center', justifyContent: 'center',
  },
  ctaBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
