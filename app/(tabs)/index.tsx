import { useEffect, useRef, useState, useCallback } from 'react';
import {
  StyleSheet, View, TouchableOpacity, Image,
  ActivityIndicator, Text, Animated,
} from 'react-native';
import {
  NaverMapView, NaverMapMarkerOverlay,
  type NaverMapViewRef, type Region,
} from '@mj-studio/react-native-naver-map';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../lib/supabase';
import { usePosts } from '../../hooks/usePosts';
import { useLocation } from '../../hooks/useLocation';
import { useAuth } from '../../hooks/useAuth';
import { Post } from '../../types';

function FloatingPin({ imageUri }: { imageUri: string }) {
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -6, duration: 1400, useNativeDriver: false }),
        Animated.timing(floatAnim, { toValue: 0, duration: 1400, useNativeDriver: false }),
      ])
    ).start();
  }, []);

  return (
    <Animated.View style={{ transform: [{ translateY: floatAnim }] }}>
      <View style={pinStyles.card}>
        <Image source={{ uri: imageUri }} style={pinStyles.image} />
      </View>
    </Animated.View>
  );
}

const pinStyles = StyleSheet.create({
  card: {
    width: 64,
    height: 64,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: '#fff',
    overflow: 'hidden',
    backgroundColor: '#e0e0e0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  image: {
    width: '100%',
    height: '100%',
  },
});


export default function MapScreen() {
  const insets = useSafeAreaInsets();
  const { posts, loading, fetchPostsByRegion } = usePosts();
  const { location, permissionStatus, requestPermission } = useLocation();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useFocusEffect(useCallback(() => {
    if (!user) return;
    supabase
      .from('sgg_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', user.id)
      .eq('is_read', false)
      .then(({ count }) => setUnreadCount(count ?? 0));
  }, [user]));
  const mapRef = useRef<NaverMapViewRef>(null);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const cardAnim = useRef(new Animated.Value(0)).current;
  const currentCamera = useRef({ lat: location?.lat ?? 37.5643, lng: location?.lng ?? 126.9393, zoom: 14 });

  const showCard = (post: Post) => {
    setSelectedPost(post);
    Animated.spring(cardAnim, { toValue: 1, useNativeDriver: true, tension: 60, friction: 10 }).start();
  };

  const hideCard = () => {
    Animated.timing(cardAnim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setSelectedPost(null));
  };

  const cardTranslateY = cardAnim.interpolate({ inputRange: [0, 1], outputRange: [220, 0] });

  const handleCameraIdle = ({ region, zoom, latitude, longitude }: { region: Region; zoom?: number; latitude?: number; longitude?: number }) => {
    if (zoom != null) currentCamera.current.zoom = zoom;
    if (latitude != null) currentCamera.current.lat = latitude;
    if (longitude != null) currentCamera.current.lng = longitude;
    fetchPostsByRegion({
      minLat: region.latitude,
      maxLat: region.latitude + region.latitudeDelta,
      minLng: region.longitude,
      maxLng: region.longitude + region.longitudeDelta,
    });
  };

  const zoomIn = () => {
    const next = Math.min(currentCamera.current.zoom + 1, 21);
    currentCamera.current.zoom = next;
    mapRef.current?.animateCameraTo({ latitude: currentCamera.current.lat, longitude: currentCamera.current.lng, zoom: next });
  };

  const zoomOut = () => {
    const next = Math.max(currentCamera.current.zoom - 1, 1);
    currentCamera.current.zoom = next;
    mapRef.current?.animateCameraTo({ latitude: currentCamera.current.lat, longitude: currentCamera.current.lng, zoom: next });
  };

  useEffect(() => {
    if (location) {
      mapRef.current?.animateCameraTo({ latitude: location.lat, longitude: location.lng, zoom: 15 });
    }
  }, [location]);

  if (permissionStatus === 'denied') {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <Ionicons name="location-outline" size={72} color="#ddd" />
        <Text style={styles.permTitle}>위치 권한이 필요해요</Text>
        <Text style={styles.permDesc}>내 주변 낙서를 보고{'\n'}새 낙서를 올리려면 위치 정보가 필요합니다.</Text>
        <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
          <Text style={styles.permBtnText}>위치 권한 허용하기</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (permissionStatus === 'undetermined' || (permissionStatus === 'granted' && !location)) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#111" />
        <Text style={styles.loadingText}>위치를 불러오는 중...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* 상단 헤더 */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.logo}>sgg</Text>
        <TouchableOpacity style={styles.bellBtn} onPress={() => router.push('/notifications')}>
          <Ionicons name="notifications-outline" size={22} color="#111" />
          {unreadCount > 0 && (
            <View style={styles.bellBadge}>
              <Text style={styles.bellBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* 지도 */}
      <NaverMapView
        ref={mapRef}
        style={styles.map}
        initialCamera={{ latitude: location?.lat ?? 37.5643, longitude: location?.lng ?? 126.9393, zoom: 14 }}
        onCameraIdle={handleCameraIdle}
        onTapMap={hideCard}
        isShowZoomControls={false}
      >
        {/* 현재 위치 파란 점 */}
        {location && (
          <NaverMapMarkerOverlay
            latitude={location.lat}
            longitude={location.lng}
            width={22}
            height={22}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <View style={styles.myLocationDot}>
              <View style={styles.myLocationInner} />
            </View>
          </NaverMapMarkerOverlay>
        )}
        {posts.map((post) => (
          <NaverMapMarkerOverlay
            key={post.id}
            latitude={post.lat}
            longitude={post.lng}
            onTap={() => showCard(post)}
            width={70}
            height={80}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <FloatingPin imageUri={post.image_url} />
          </NaverMapMarkerOverlay>
        ))}
      </NaverMapView>

      {loading && (
        <View style={styles.loader}>
          <ActivityIndicator color="#111" size="small" />
        </View>
      )}

      {/* 우하단 컨트롤 패널 */}
      <View style={[styles.mapControls, { bottom: selectedPost ? 230 : insets.bottom + 96 }]}>
        <TouchableOpacity style={styles.mapControlBtn} onPress={zoomIn}>
          <Ionicons name="add" size={20} color="#111" />
        </TouchableOpacity>
        <View style={{ height: 6 }} />
        <TouchableOpacity style={styles.mapControlBtn} onPress={zoomOut}>
          <Ionicons name="remove" size={20} color="#111" />
        </TouchableOpacity>
        <View style={{ height: 10 }} />
        <TouchableOpacity style={styles.mapControlBtn} onPress={() => mapRef.current?.animateCameraTo({ latitude: location!.lat, longitude: location!.lng, zoom: 15 })}>
          <Ionicons name="locate-outline" size={20} color="#111" />
        </TouchableOpacity>
      </View>

      {/* 하단 미리보기 카드 */}
      {selectedPost && (
        <Animated.View
          style={[
            styles.previewCard,
            { paddingBottom: insets.bottom + 16, transform: [{ translateY: cardTranslateY }] },
          ]}
        >
          <View style={styles.previewHandle} />
          <View style={styles.previewContent}>
            <TouchableOpacity onPress={() => router.push(`/post/${selectedPost.id}`)}>
              <Image source={{ uri: selectedPost.image_url }} style={styles.previewThumb} />
            </TouchableOpacity>
            <View style={styles.previewInfo}>
              <View style={styles.previewMeta}>
                <Ionicons name="pencil" size={14} color="#FF4757" />
                <Text style={styles.previewCount}>낙서 {selectedPost.doodle_count}개</Text>
              </View>
              <Text style={styles.previewDate}>
                {new Date(selectedPost.created_at).toLocaleDateString('ko-KR')}
              </Text>
              <TouchableOpacity onPress={() => router.push(`/post/${selectedPost.id}`)}>
                <Text style={styles.previewDetail}>자세히 보기 →</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.previewClose} onPress={hideCard}>
              <Ionicons name="close" size={18} color="#999" />
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={styles.previewDoodleBtn}
            onPress={() => router.push({ pathname: '/editor', params: { imageUri: selectedPost.image_url, postId: selectedPost.id } })}
          >
            <Text style={styles.previewDoodleBtnText}>✏️ 덧칠하기</Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },

  header: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingBottom: 10, backgroundColor: '#fff',
  },
  logo: { fontSize: 22, fontWeight: '800', color: '#111', letterSpacing: -1 },
  bellBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  bellBadge: {
    position: 'absolute', top: 2, right: 2,
    minWidth: 16, height: 16, borderRadius: 8,
    backgroundColor: '#FF4757', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 3,
  },
  bellBadgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },

  map: { flex: 1, marginTop: 60 },

  myLocationDot: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: 'rgba(66,133,244,0.25)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: 'rgba(66,133,244,0.4)',
  },
  myLocationInner: {
    width: 12, height: 12, borderRadius: 6,
    backgroundColor: '#4285F4',
    borderWidth: 2, borderColor: '#fff',
    shadowColor: '#4285F4', shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6, shadowRadius: 4, elevation: 4,
  },

  locationBtn: {
    position: 'absolute', right: 16,
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12, shadowRadius: 6, elevation: 4,
  },

  mapControls: {
    position: 'absolute', right: 16,
    alignItems: 'center',
  },
  mapControlBtn: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14, shadowRadius: 6, elevation: 4,
  },

  loader: {
    position: 'absolute', top: 100, alignSelf: 'center',
    backgroundColor: '#fff', padding: 8, borderRadius: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
  },

  /* 하단 미리보기 카드 */
  previewCard: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: '#fff',
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: 20, paddingTop: 12, gap: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08, shadowRadius: 12, elevation: 16,
  },
  previewHandle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: '#e0e0e0', alignSelf: 'center', marginBottom: 4,
  },
  previewContent: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  previewThumb: {
    width: 80, height: 80, borderRadius: 12, backgroundColor: '#eee',
  },
  previewInfo: { flex: 1, gap: 4 },
  previewMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  previewCount: { fontSize: 13, color: '#FF4757', fontWeight: '600' },
  previewDate: { fontSize: 12, color: '#999' },
  previewDetail: { fontSize: 13, color: '#555', marginTop: 6 },
  previewClose: { padding: 4 },

  previewDoodleBtn: {
    backgroundColor: '#111', borderRadius: 16,
    height: 52, alignItems: 'center', justifyContent: 'center',
  },
  previewDoodleBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', gap: 16, paddingHorizontal: 32 },
  permTitle: { fontSize: 20, fontWeight: '700', color: '#111' },
  permDesc: { fontSize: 15, color: '#888', textAlign: 'center', lineHeight: 22 },
  permBtn: { backgroundColor: '#111', paddingHorizontal: 28, paddingVertical: 14, borderRadius: 28, marginTop: 8 },
  permBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  loadingText: { fontSize: 14, color: '#999', marginTop: 8 },
});
