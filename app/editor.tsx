import { useRef, useState } from 'react';
import {
  StyleSheet, View, TouchableOpacity, Text,
  ActivityIndicator, Alert, ScrollView, Modal,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Canvas as SkiaCanvas, Circle, SweepGradient, vec } from '@shopify/react-native-skia';
import DoodleCanvas, { DoodleCanvasRef, DrawTool } from '../components/editor/DoodleCanvas';
import { usePosts } from '../hooks/usePosts';
import { useAuth } from '../hooks/useAuth';
import { useLocation } from '../hooks/useLocation';

type EditorTab = 'brush' | 'stamp' | 'text' | 'eraser';

const COLORS = ['#FFFFFF', '#1a1a1a', '#FFD600', '#4CD964', '#00C2FF', '#9B59B6', '#FF4757'];

const FULL_PALETTE = [
  '#FF0000', '#FF4757', '#FF6348', '#FFA502', '#FFD600', '#FFEAA7', '#FDCB6E', '#E17055',
  '#4CD964', '#2ECC71', '#00B894', '#00CEC9', '#00C2FF', '#0984E3', '#74B9FF', '#A29BFE',
  '#9B59B6', '#6C5CE7', '#FD79A8', '#E84393', '#FF4D8B', '#B8336A', '#C0392B', '#922B21',
  '#FFFFFF', '#F5F5F5', '#E0E0E0', '#BDBDBD', '#9E9E9E', '#757575', '#424242', '#1a1a1a',
];

const STAMP_CATEGORIES: { label: string; emojis: string[] }[] = [
  { label: '추천', emojis: ['❤️', '⭐', '✨', '🎉', '👍', '🔥', '💯', '🙌'] },
  { label: '감정', emojis: ['😊', '😍', '🥰', '😂', '😭', '😎', '🥺', '😤'] },
  { label: '자연', emojis: ['🌸', '🌿', '🌈', '☁️', '🌊', '🌻', '🍃', '🌙'] },
  { label: '음식', emojis: ['☕', '🍕', '🍦', '🧋', '🍜', '🍰', '🍺', '🥗'] },
  { label: '일상', emojis: ['📍', '📷', '🎵', '💌', '🛍️', '🎨', '📚', '✏️'] },
  { label: '여행', emojis: ['✈️', '🗺️', '🏔️', '🏖️', '🚂', '🗼', '🏕️', '🚗'] },
];

const BRUSH_TOOLS: { id: DrawTool; icon: string; family?: 'mci' }[] = [
  { id: 'marker', icon: 'brush' },
  { id: 'pen',    icon: 'pencil' },
  { id: 'pencil', icon: 'pencil-outline' },
];

export default function EditorScreen() {
  const { imageUri, postId } = useLocalSearchParams<{ imageUri: string; postId?: string }>();
  const insets = useSafeAreaInsets();
  const canvasRef = useRef<DoodleCanvasRef>(null);
  const [color, setColor] = useState('#FFD600');
  const [tool, setTool] = useState<DrawTool>('pen');
  const [activeTab, setActiveTab] = useState<EditorTab>('brush');
  const [activeStamp, setActiveStamp] = useState<string | null>(null);
  const [stampCategory, setStampCategory] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const { createPost, addDoodle } = usePosts();
  const { user } = useAuth();
  const { location } = useLocation();

  const BASE_STROKE = 10;

  const handleTabPress = (tab: EditorTab) => {
    setActiveTab(tab);
    if (tab === 'eraser') {
      setTool('eraser');
      setActiveStamp(null);
    } else if (tab === 'brush') {
      if (tool === 'eraser') setTool('pen');
      setActiveStamp(null);
    } else if (tab === 'stamp') {
      setActiveStamp(activeStamp ?? STAMP_CATEGORIES[0].emojis[0]);
    } else if (tab === 'text') {
      // 추후 구현
    }
  };

  const handleDone = async () => {
    if (!user) {
      Alert.alert('로그인 필요', '낙서를 올리려면 로그인이 필요합니다.', [
        { text: '취소' },
        { text: '로그인', onPress: () => router.push('/auth') },
      ]);
      return;
    }
    setUploading(true);
    try {
      const tempUri = await canvasRef.current?.exportAsJpeg();
      if (!tempUri) throw new Error('이미지 추출 실패');
      if (postId) {
        const { error } = await addDoodle({ postId, imageUri: tempUri, userId: user.id });
        if (error) throw error;
        router.back();
      } else {
        if (!location) throw new Error('위치 정보를 가져올 수 없습니다.');
        const { error } = await createPost({ lat: location.lat, lng: location.lng, imageUri: tempUri, userId: user.id });
        if (error) throw error;
        router.replace('/(tabs)');
      }
    } catch (e: any) {
      Alert.alert('업로드 실패', e.message ?? '다시 시도해주세요.');
    } finally {
      setUploading(false);
    }
  };

  if (!imageUri) return null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>

      {/* 상단 바 */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={22} color="#111" />
        </TouchableOpacity>
        <Text style={styles.title}>{postId ? '낙서 추가' : '낙서 편집'}</Text>
        <TouchableOpacity onPress={handleDone} disabled={uploading} style={[styles.doneTextBtn, uploading && { opacity: 0.5 }]}>
          {uploading
            ? <ActivityIndicator size="small" color="#111" />
            : <Text style={styles.doneText}>완료</Text>
          }
        </TouchableOpacity>
      </View>

      {/* 캔버스 */}
      <View style={styles.canvasWrapper}>
        <DoodleCanvas
          ref={canvasRef}
          imageUri={imageUri}
          color={color}
          strokeWidth={BASE_STROKE}
          tool={tool}
          activeStamp={activeStamp}
        />
      </View>

      {/* 하단 툴바 */}
      <View style={[styles.toolbar, { paddingBottom: insets.bottom + 8 }]}>

        {/* 탭 컨텐츠 */}
        {activeTab === 'brush' && (
          <View style={styles.brushPanel}>
            {/* 색상 팔레트 */}
            <View style={styles.paletteRow}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.paletteScroll}>
                {COLORS.map((c) => (
                  <TouchableOpacity
                    key={c}
                    onPress={() => { setColor(c); if (tool === 'eraser') setTool('pen'); }}
                    style={[styles.colorDotOuter, color === c && tool !== 'eraser' && styles.colorDotOuterActive]}
                  >
                    <View style={[styles.colorDot, { backgroundColor: c }, c === '#FFFFFF' && styles.colorDotWhite]} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity onPress={() => setShowColorPicker(true)} style={styles.rainbowBtn}>
                <SkiaCanvas style={{ width: 30, height: 30 }} pointerEvents="none">
                  <Circle cx={15} cy={15} r={15}>
                    <SweepGradient c={vec(15, 15)} colors={['#FF0000', '#FFD600', '#4CD964', '#00C2FF', '#9B59B6', '#FF4757', '#FF0000']} />
                  </Circle>
                </SkiaCanvas>
              </TouchableOpacity>
            </View>

            {/* 브러시 타입 */}
            <View style={styles.brushRow}>
              {BRUSH_TOOLS.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.toolBtn, tool === t.id && styles.toolBtnActive]}
                  onPress={() => setTool(t.id)}
                >
                  <Ionicons name={t.icon as any} size={22} color={tool === t.id ? '#111' : '#bbb'} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}

        {activeTab === 'stamp' && (
          <View style={styles.stampPanel}>
            {/* 카테고리 탭 */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRow}>
              {STAMP_CATEGORIES.map((cat, i) => (
                <TouchableOpacity
                  key={cat.label}
                  onPress={() => setStampCategory(i)}
                  style={[styles.categoryBtn, stampCategory === i && styles.categoryBtnActive]}
                >
                  <Text style={[styles.categoryLabel, stampCategory === i && styles.categoryLabelActive]}>{cat.label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* 이모지 그리드 */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stampGrid}>
              {STAMP_CATEGORIES[stampCategory].emojis.map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  onPress={() => setActiveStamp(emoji)}
                  style={[styles.stampBtn, activeStamp === emoji && styles.stampBtnActive]}
                >
                  <Text style={styles.stampEmoji}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {activeTab === 'text' && (
          <View style={styles.comingSoon}>
            <Text style={styles.comingSoonText}>텍스트 기능은 준비 중이에요 ✍️</Text>
          </View>
        )}

        {activeTab === 'eraser' && (
          <View style={styles.eraserPanel}>
            <MaterialCommunityIcons name="eraser" size={28} color="#bbb" />
            <Text style={styles.eraserLabel}>캔버스를 문질러 지워요</Text>
          </View>
        )}

        {/* undo / redo / 전체 지우기 */}
        <View style={styles.bottomRow}>
          <TouchableOpacity style={styles.historyBtn} onPress={() => canvasRef.current?.undo()}>
            <Ionicons name="arrow-undo" size={20} color="#555" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.historyBtn} onPress={() => canvasRef.current?.redo()}>
            <Ionicons name="arrow-redo" size={20} color="#555" />
          </TouchableOpacity>
          <View style={{ flex: 1 }} />
          <TouchableOpacity
            style={styles.clearAllBtn}
            onPress={() => Alert.alert('전체 지우기', '모든 낙서를 지울까요?', [
              { text: '취소', style: 'cancel' },
              { text: '지우기', style: 'destructive', onPress: () => canvasRef.current?.clear() },
            ])}
          >
            <Ionicons name="scan-outline" size={16} color="#555" />
            <Text style={styles.clearAllText}>전체 지우기</Text>
          </TouchableOpacity>
        </View>

        {/* 탭 바 */}
        <View style={styles.tabBar}>
          {([
            { id: 'brush' as EditorTab,  label: '브러시', icon: 'brush-outline' },
            { id: 'stamp' as EditorTab,  label: '스탬프', icon: 'happy-outline' },
            { id: 'text'  as EditorTab,  label: '텍스트', icon: 'text-outline' },
            { id: 'eraser' as EditorTab, label: '지우개', icon: 'eraser' },
          ]).map((tab) => (
            <TouchableOpacity
              key={tab.id}
              style={[styles.tabItem, activeTab === tab.id && styles.tabItemActive]}
              onPress={() => handleTabPress(tab.id)}
            >
              {tab.id === 'eraser'
                ? <MaterialCommunityIcons name="eraser" size={20} color={activeTab === tab.id ? '#111' : '#bbb'} />
                : <Ionicons name={tab.icon as any} size={20} color={activeTab === tab.id ? '#111' : '#bbb'} />
              }
              <Text style={[styles.tabLabel, activeTab === tab.id && styles.tabLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* 전체 색상 팔레트 모달 */}
      <Modal visible={showColorPicker} transparent animationType="slide" onRequestClose={() => setShowColorPicker(false)}>
        <View style={styles.modalOverlay}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setShowColorPicker(false)} />
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>색상 선택</Text>
            <View style={styles.paletteGrid}>
              {FULL_PALETTE.map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => { setColor(c); if (tool === 'eraser') setTool('pen'); setShowColorPicker(false); }}
                  style={[styles.gridDotOuter, color === c && tool !== 'eraser' && styles.colorDotOuterActive]}
                >
                  <View style={[styles.gridDot, { backgroundColor: c }, c === '#FFFFFF' && styles.colorDotWhite]} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },

  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12,
  },
  title: { fontSize: 16, fontWeight: '600', color: '#111' },
  iconBtn: { padding: 4, width: 48 },
  doneTextBtn: { padding: 4, width: 48, alignItems: 'flex-end' },
  doneText: { fontSize: 16, fontWeight: '600', color: '#111' },

  canvasWrapper: { flex: 1 },

  toolbar: {
    backgroundColor: '#fff', paddingTop: 8, paddingHorizontal: 20,
    borderTopWidth: 1, borderTopColor: '#f0f0f0', gap: 10,
  },

  /* 브러시 패널 */
  brushPanel: { gap: 10 },
  paletteRow: { flexDirection: 'row', alignItems: 'center' },
  paletteScroll: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 8 },
  colorDotOuter: {
    width: 38, height: 38, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2.5, borderColor: 'transparent',
  },
  colorDotOuterActive: { borderColor: '#111' },
  colorDot: { width: 27, height: 27, borderRadius: 14 },
  colorDotWhite: { borderWidth: 1.5, borderColor: '#ddd' },
  rainbowBtn: { marginLeft: 8, width: 30, height: 30, borderRadius: 15 },

  brushRow: { flexDirection: 'row', gap: 6 },
  toolBtn: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  toolBtnActive: { backgroundColor: '#f0f0f0' },

  /* 스탬프 패널 */
  stampPanel: { gap: 10 },
  categoryRow: { flexDirection: 'row', gap: 8, paddingBottom: 2 },
  categoryBtn: {
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 16, borderWidth: 1.5, borderColor: '#e0e0e0',
    backgroundColor: '#fff',
  },
  categoryBtnActive: { backgroundColor: '#111', borderColor: '#111' },
  categoryLabel: { fontSize: 13, fontWeight: '600', color: '#888' },
  categoryLabelActive: { color: '#fff' },
  stampGrid: { flexDirection: 'row', gap: 8 },
  stampBtn: {
    width: 50, height: 50, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#f8f8f8',
  },
  stampBtnActive: {
    backgroundColor: '#fff',
    borderWidth: 2.5, borderColor: '#111',
  },
  stampEmoji: { fontSize: 26 },

  /* 텍스트 패널 */
  comingSoon: {
    height: 80, alignItems: 'center', justifyContent: 'center',
  },
  comingSoonText: { fontSize: 14, color: '#bbb' },

  /* 지우개 패널 */
  eraserPanel: {
    height: 80, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 10,
  },
  eraserLabel: { fontSize: 14, color: '#bbb' },

  /* undo/redo/clear */
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  historyBtn: { width: 40, height: 36, alignItems: 'center', justifyContent: 'center' },
  clearAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  clearAllText: { fontSize: 13, color: '#555', fontWeight: '500' },

  /* 탭 바 */
  tabBar: {
    flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#f0f0f0',
    paddingTop: 8,
  },
  tabItem: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: 3, paddingVertical: 4,
  },
  tabItemActive: {},
  tabLabel: { fontSize: 11, color: '#bbb', fontWeight: '500' },
  tabLabelActive: { color: '#111' },

  /* 색상 모달 */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22,
    paddingTop: 20, paddingHorizontal: 20, paddingBottom: 40, gap: 18,
  },
  modalTitle: { fontSize: 16, fontWeight: '600', color: '#111', textAlign: 'center' },
  paletteGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  gridDotOuter: {
    width: 46, height: 46, borderRadius: 23,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2.5, borderColor: 'transparent',
  },
  gridDot: { width: 34, height: 34, borderRadius: 17 },
});
