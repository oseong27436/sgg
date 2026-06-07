import { useState, useRef, useEffect } from 'react';
import { StyleSheet, View, TouchableOpacity, Text, Image, ActivityIndicator, Alert } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import { usePosts } from '../hooks/usePosts';
import { useAuth } from '../hooks/useAuth';
import { useLocation } from '../hooks/useLocation';

export default function CameraScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [capturing, setCapturing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('back');
  const [flash, setFlash] = useState<'off' | 'on' | 'auto'>('off');
  const ZOOM_PRESETS = [
    { label: '0.5×', value: 0 },
    { label: '1×',   value: 0.01 },
    { label: '1.5×', value: 0.2 },
    { label: '2×',   value: 0.4 },
  ] as const;
  const [zoom, setZoom] = useState(0.01);
  const [activePreset, setActivePreset] = useState(1);
  const startZoom = useSharedValue(0);
  const currentZoom = useSharedValue(0);
  const setZoomJS = (val: number) => {
    setZoom(val);
    let best = 0;
    ZOOM_PRESETS.forEach((p, i) => {
      if (Math.abs(p.value - val) < Math.abs(ZOOM_PRESETS[best].value - val)) best = i;
    });
    setActivePreset(best);
  };
  const pinchGesture = Gesture.Pinch()
    .onStart(() => { 'worklet'; startZoom.value = currentZoom.value; })
    .onUpdate(e => {
      'worklet';
      const next = Math.min(1, Math.max(0, startZoom.value + (e.scale - 1) * 0.5));
      currentZoom.value = next;
      runOnJS(setZoomJS)(next);
    });
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [isEdited, setIsEdited] = useState(false);
  const insets = useSafeAreaInsets();

  const params = useLocalSearchParams<{ previewUri?: string; isEdited?: string; postId?: string }>();
  const { createPost, addDoodle } = usePosts();
  const { user } = useAuth();
  const { location } = useLocation();

  const postId = params.postId ?? null;

  useEffect(() => {
    if (params.previewUri) {
      setPreviewUri(params.previewUri);
      setIsEdited(params.isEdited === '1');
    }
  }, [params.previewUri]);

  const handleUpload = async () => {
    if (!previewUri) return;
    if (!user) {
      Alert.alert('로그인 필요', '낙서를 올리려면 로그인이 필요합니다.', [
        { text: '취소' },
        { text: '로그인', onPress: () => router.push('/auth') },
      ]);
      return;
    }
    setUploading(true);
    try {
      if (postId) {
        const { error } = await addDoodle({ postId, imageUri: previewUri, userId: user.id });
        if (error) throw error;
      } else {
        if (!location) {
          Alert.alert('위치 오류', '위치 정보를 가져올 수 없습니다.');
          return;
        }
        const { error } = await createPost({ lat: location.lat, lng: location.lng, imageUri: previewUri, userId: user.id });
        if (error) throw error;
      }
      router.replace('/(tabs)');
    } catch (e: any) {
      Alert.alert('업로드 실패', e.message ?? '다시 시도해주세요.');
    } finally {
      setUploading(false);
    }
  };

  if (!permission) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <View style={styles.permissionContainer}>
        <Text style={styles.permissionText}>카메라 권한이 필요합니다.</Text>
        <TouchableOpacity style={styles.permissionBtn} onPress={requestPermission}>
          <Text style={styles.permissionBtnText}>권한 허용</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const handleCapture = async () => {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
      if (photo) {
        setPreviewUri(photo.uri);
        setIsEdited(false);
        setZoom(0.01);
        currentZoom.value = 0.01;
        setActivePreset(1);
      }
    } finally {
      setCapturing(false);
    }
  };

  if (previewUri) {
    return (
      <View style={styles.container}>
        <Image source={{ uri: previewUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />

        {/* 뒤로 (다시 찍기) */}
        <TouchableOpacity
          style={[styles.closeBtn, { top: insets.top + 16 }]}
          onPress={() => { setPreviewUri(null); setIsEdited(false); }}
        >
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>

        {/* 업로드 → */}
        <TouchableOpacity
          style={[styles.uploadBtn, { top: insets.top + 16 }]}
          onPress={handleUpload}
          disabled={uploading}
        >
          {uploading
            ? <ActivityIndicator size="small" color="#fff" />
            : <Ionicons name="arrow-forward" size={26} color="#fff" />
          }
        </TouchableOpacity>

        {/* 낙서하기 / 덧칠하기 (편집 전에만) */}
        {!isEdited && (
          <View style={[styles.bottomActions, { paddingBottom: insets.bottom + 32 }]}>
            <TouchableOpacity
              style={styles.doodleBtn}
              onPress={() => router.replace({ pathname: '/editor', params: { imageUri: previewUri, ...(postId ? { postId } : {}) } })}
            >
              <Text style={styles.doodleBtnText}>{postId ? '✏️ 덧칠하기' : '✏️ 낙서하기'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <GestureDetector gesture={pinchGesture}>
        <CameraView ref={cameraRef} style={styles.camera} facing={facing} flash={flash} zoom={zoom} />
      </GestureDetector>

      <TouchableOpacity
        style={[styles.closeBtn, { top: insets.top + 16 }]}
        onPress={() => router.back()}
      >
        <Ionicons name="close" size={28} color="#fff" />
      </TouchableOpacity>

      <View style={[styles.controls, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.zoomPresets}>
          {ZOOM_PRESETS.map((preset, i) => (
            <TouchableOpacity
              key={preset.label}
              onPress={() => {
                setActivePreset(i);
                setZoom(preset.value);
                currentZoom.value = preset.value;
              }}
              style={[styles.zoomPresetBtn, activePreset === i && styles.zoomPresetActive]}
            >
              <Text style={[styles.zoomPresetText, activePreset === i && styles.zoomPresetTextActive]}>
                {preset.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.controlsRow}>
          <TouchableOpacity
            style={styles.flipBtn}
            onPress={() => setFlash(f => f === 'off' ? 'on' : f === 'on' ? 'auto' : 'off')}
          >
            <Ionicons
              name={flash === 'off' ? 'flash-off' : flash === 'on' ? 'flash' : 'flash-outline'}
              size={24}
              color={flash === 'off' ? 'rgba(255,255,255,0.5)' : '#FFD600'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.shutterBtn, capturing && styles.shutterBtnDisabled]}
            onPress={handleCapture}
            disabled={capturing}
          />
          <TouchableOpacity
            style={styles.flipBtn}
            onPress={() => setFacing(f => f === 'back' ? 'front' : 'back')}
          >
            <Ionicons name="camera-reverse-outline" size={28} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },

  closeBtn: {
    position: 'absolute', left: 20,
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center', justifyContent: 'center',
  },
  uploadBtn: {
    position: 'absolute', right: 20,
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center', justifyContent: 'center',
  },

  bottomActions: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    alignItems: 'center',
  },
  doodleBtn: {
    backgroundColor: '#fff',
    paddingHorizontal: 40, paddingVertical: 16,
    borderRadius: 32,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2, shadowRadius: 8, elevation: 6,
  },
  doodleBtnText: { fontSize: 18, fontWeight: '700', color: '#111' },

  controls: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  zoomPresets: {
    flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 18,
  },
  zoomPresetBtn: {
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  zoomPresetActive: { backgroundColor: 'rgba(255,196,0,0.9)' },
  zoomPresetText: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '600' },
  zoomPresetTextActive: { color: '#111' },
  controlsRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: 40,
  },
  flipBtn: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  shutterBtn: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: '#fff', borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  shutterBtnDisabled: { opacity: 0.5 },
  permissionContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  permissionText: { fontSize: 16, color: '#333' },
  permissionBtn: { backgroundColor: '#FF4757', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
  permissionBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
