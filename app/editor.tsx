import { useRef, useState } from 'react';
import {
  StyleSheet, View, TouchableOpacity, Text,
  ActivityIndicator, Alert, ScrollView, Modal, Image, Animated,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Canvas as SkiaCanvas, Circle, SweepGradient, vec } from '@shopify/react-native-skia';
import DoodleCanvas, { DoodleCanvasRef, DrawTool } from '../components/editor/DoodleCanvas';

type EditorTab = 'brush' | 'stamp' | 'text' | 'eraser';

const COLORS = ['#FFFFFF', '#1a1a1a', '#FFD600', '#4CD964', '#00C2FF', '#9B59B6', '#FF4757'];

const FULL_PALETTE = [
  '#FF0000', '#FF4757', '#FF6348', '#FFA502', '#FFD600', '#FFEAA7', '#FDCB6E', '#E17055',
  '#4CD964', '#2ECC71', '#00B894', '#00CEC9', '#00C2FF', '#0984E3', '#74B9FF', '#A29BFE',
  '#9B59B6', '#6C5CE7', '#FD79A8', '#E84393', '#FF4D8B', '#B8336A', '#C0392B', '#922B21',
  '#FFFFFF', '#F5F5F5', '#E0E0E0', '#BDBDBD', '#9E9E9E', '#757575', '#424242', '#1a1a1a',
];

const STAMP_CATEGORIES: { label: string; emojis: string[] }[] = [
  { label: '커스텀', emojis: [
    'img:map_pin', 'img:speech_bubble_here', 'img:recommended', 'img:route_pins',
    'img:camera_click', 'img:heart_face', 'img:like_bubble', 'img:phone_heart',
    'img:shooting_star', 'img:sparkles',
  ] },
  { label: '추천', emojis: ['❤️', '⭐', '✨', '🎉', '👍', '🔥', '💯', '🙌'] },
  { label: '감정', emojis: ['😊', '😍', '🥰', '😂', '😭', '😎', '🥺', '😤'] },
  { label: '자연', emojis: ['🌸', '🌿', '🌈', '☁️', '🌊', '🌻', '🍃', '🌙'] },
  { label: '음식', emojis: ['☕', '🍕', '🍦', '🧋', '🍜', '🍰', '🍺', '🥗'] },
  { label: '일상', emojis: ['📍', '📷', '🎵', '💌', '🛍️', '🎨', '📚', '✏️'] },
  { label: '여행', emojis: ['✈️', '🗺️', '🏔️', '🏖️', '🚂', '🗼', '🏕️', '🚗'] },
];

const IMAGE_STAMP_PREVIEWS: Record<string, ReturnType<typeof require>> = {
  'img:map_pin':            require('../assets/stamps/map_pin.png'),
  'img:speech_bubble_here': require('../assets/stamps/speech_bubble_here.png'),
  'img:recommended':        require('../assets/stamps/recommended.png'),
  'img:route_pins':         require('../assets/stamps/route_pins.png'),
  'img:camera_click':       require('../assets/stamps/camera_click.png'),
  'img:heart_face':         require('../assets/stamps/heart_face.png'),
  'img:like_bubble':        require('../assets/stamps/like_bubble.png'),
  'img:phone_heart':        require('../assets/stamps/phone_heart.png'),
  'img:shooting_star':      require('../assets/stamps/shooting_star.png'),
  'img:sparkles':           require('../assets/stamps/sparkles.png'),
};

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
  const [tool, setTool] = useState<DrawTool | null>('pen');
  const [activeTab, setActiveTab] = useState<EditorTab>('brush');
  const [activeStamp, setActiveStamp] = useState<string | null>(null);
  const [stampCategory, setStampCategory] = useState(0);
  const [stampSize, setStampSize] = useState<'S' | 'M' | 'L'>('M');
  const [uploading, setUploading] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastAnim = useRef(new Animated.Value(0)).current;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    Animated.sequence([
      Animated.timing(toastAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.delay(900),
      Animated.timing(toastAnim, { toValue: 0, duration: 400, useNativeDriver: true }),
    ]).start();
  };

  const BASE_STROKE = 10;

  const handleTabPress = (tab: EditorTab) => {
    setActiveTab(tab);
    if (tab === 'eraser') {
      setTool('eraser');
      setActiveStamp(null);
      showToast('문질러서 낙서를 지워요');
    } else if (tab === 'brush') {
      if (tool === 'eraser' || tool === null) setTool('pen');
      setActiveStamp(null);
    } else if (tab === 'stamp') {
      setActiveStamp(activeStamp ?? STAMP_CATEGORIES[0].emojis[0]);
    } else if (tab === 'text') {
      showToast('텍스트 기능은 준비 중이에요 ✍️');
    }
  };

  const handleDone = async () => {
    setUploading(true);
    try {
      const tempUri = await canvasRef.current?.exportAsJpeg();
      if (!tempUri) throw new Error('이미지 추출 실패');
      router.replace({
        pathname: '/camera',
        params: { previewUri: tempUri, isEdited: '1', ...(postId ? { postId } : {}) },
      });
    } catch (e: any) {
      Alert.alert('오류', e.message ?? '다시 시도해주세요.');
    } finally {
      setUploading(false);
    }
  };

  if (!imageUri) return null;

  return (
    <View style={styles.container}>

      {/* 상단 바 */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        {hasChanges
          ? <TouchableOpacity style={styles.iconBtn} onPress={() => canvasRef.current?.undo()}>
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>
          : <View style={styles.iconBtn} />
        }
        <Text style={styles.title}>{postId ? '낙서 추가' : '낙서하기'}</Text>
        <TouchableOpacity onPress={handleDone} disabled={uploading} style={[styles.doneTextBtn, uploading && { opacity: 0.5 }]}>
          {uploading
            ? <ActivityIndicator size="small" color="#fff" />
            : <Text style={styles.doneText}>완료</Text>
          }
        </TouchableOpacity>
      </View>

      {/* 캔버스 - 전체 화면 */}
      <View style={StyleSheet.absoluteFill}>
        <DoodleCanvas
          ref={canvasRef}
          imageUri={imageUri}
          color={color}
          strokeWidth={BASE_STROKE}
          tool={tool}
          activeStamp={activeStamp}
          onStampPlaced={() => setActiveStamp(null)}
          disableDraw={activeTab === 'stamp' || !tool}
          onChange={(hasItems) => setHasChanges(hasItems)}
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
                  onPress={() => setTool(tool === t.id ? null : t.id)}
                >
                  <Ionicons name={t.icon as any} size={22} color={tool === t.id ? '#fff' : 'rgba(255,255,255,0.4)'} />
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

            {/* 스탬프 그리드 */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stampGrid}>
              {STAMP_CATEGORIES[stampCategory].emojis.map((emoji) => (
                <TouchableOpacity
                  key={emoji}
                  onPress={() => setActiveStamp(emoji)}
                  style={[styles.stampBtn, activeStamp === emoji && styles.stampBtnActive]}
                >
                  {emoji.startsWith('img:') ? (
                    <Image source={IMAGE_STAMP_PREVIEWS[emoji]} style={styles.stampImage} />
                  ) : (
                    <Text style={styles.stampEmoji}>{emoji}</Text>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* 탭 바 */}
        <View style={[styles.tabBar]}>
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
                ? <MaterialCommunityIcons name="eraser" size={20} color={activeTab === tab.id ? '#fff' : 'rgba(255,255,255,0.4)'} />
                : <Ionicons name={tab.icon as any} size={20} color={activeTab === tab.id ? '#fff' : 'rgba(255,255,255,0.4)'} />
              }
              <Text style={[styles.tabLabel, activeTab === tab.id && styles.tabLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* 토스트 */}
      <Animated.View pointerEvents="none" style={[styles.toast, { opacity: toastAnim }]}>
        <Text style={styles.toastText}>{toastMsg}</Text>
      </Animated.View>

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
  container: { flex: 1, backgroundColor: '#000' },

  topBar: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 12,
  },
  title: { fontSize: 16, fontWeight: '600', color: '#fff' },
  iconBtn: { padding: 4, width: 48 },
  doneTextBtn: { padding: 4, width: 48, alignItems: 'flex-end' },
  doneText: { fontSize: 16, fontWeight: '600', color: '#fff' },

  toolbar: {
    position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 10,
    paddingTop: 8, paddingHorizontal: 20, gap: 10,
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
  colorDotOuterActive: { borderColor: '#fff' },
  colorDot: { width: 27, height: 27, borderRadius: 14 },
  colorDotWhite: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)' },
  rainbowBtn: { marginLeft: 8, width: 30, height: 30, borderRadius: 15 },

  brushRow: { flexDirection: 'row', gap: 6 },
  toolBtn: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  toolBtnActive: { backgroundColor: 'rgba(255,255,255,0.25)' },

  /* 스탬프 패널 */
  stampPanel: { gap: 10 },
  categoryRow: { flexDirection: 'row', gap: 8, paddingBottom: 2 },
  categoryBtn: {
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.5)',
    backgroundColor: 'transparent',
  },
  categoryBtnActive: { backgroundColor: 'rgba(255,255,255,0.9)', borderColor: '#fff' },
  categoryLabel: { fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.7)' },
  categoryLabelActive: { color: '#111' },
  stampGrid: { flexDirection: 'row', gap: 8 },
  stampBtn: {
    width: 50, height: 50, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  stampBtnActive: {
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderWidth: 2.5, borderColor: '#fff',
  },
  stampEmoji: { fontSize: 26 },
  stampImage: { width: 32, height: 32 },

  /* 토스트 */
  toast: {
    position: 'absolute', alignSelf: 'center', top: '45%', zIndex: 50,
    backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 20, paddingVertical: 10,
    borderRadius: 20,
  },
  toastText: { color: '#fff', fontSize: 14, fontWeight: '500' },

  /* 탭 바 */
  tabBar: {
    flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.2)', paddingTop: 8,
  },
  tabItem: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    gap: 3, paddingVertical: 4,
  },
  tabItemActive: {},
  tabLabel: { fontSize: 11, color: 'rgba(255,255,255,0.5)', fontWeight: '500' },
  tabLabelActive: { color: '#fff' },

  /* 색상 모달 */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 22, borderTopRightRadius: 22,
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
