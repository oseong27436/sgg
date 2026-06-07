import { useRef, useState, useImperativeHandle, forwardRef, useMemo } from 'react';
import { StyleSheet, View, Text, Dimensions, LayoutChangeEvent } from 'react-native';
import {
  Canvas,
  Image as SkiaImage,
  Path,
  Group,
  Paragraph,
  Skia,
  useImage,
  useCanvasRef,
  SkPath,
  SkImage,
  ImageFormat,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { unstable_batchedUpdates } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

const IMAGE_STAMP_SOURCES: Record<string, ReturnType<typeof require>> = {
  'map_pin':            require('../../assets/stamps/map_pin.png'),
  'speech_bubble_here': require('../../assets/stamps/speech_bubble_here.png'),
  'recommended':        require('../../assets/stamps/recommended.png'),
  'route_pins':         require('../../assets/stamps/route_pins.png'),
  'camera_click':       require('../../assets/stamps/camera_click.png'),
  'heart_face':         require('../../assets/stamps/heart_face.png'),
  'like_bubble':        require('../../assets/stamps/like_bubble.png'),
  'phone_heart':        require('../../assets/stamps/phone_heart.png'),
  'shooting_star':      require('../../assets/stamps/shooting_star.png'),
  'sparkles':           require('../../assets/stamps/sparkles.png'),
};

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export type DrawTool = 'marker' | 'pen' | 'pencil' | 'eraser';

const TOOL_STYLE: Record<DrawTool, { widthMult: number; opacity: number }> = {
  marker:  { widthMult: 2.2, opacity: 1 },
  pen:     { widthMult: 1.0, opacity: 1 },
  pencil:  { widthMult: 0.6, opacity: 0.55 },
  eraser:  { widthMult: 3.0, opacity: 1 },
};

interface StrokeAction {
  type: 'stroke';
  path: SkPath;
  color: string;
  strokeWidth: number;
  tool: DrawTool;
}

interface StampAction {
  type: 'stamp';
  emoji: string;
  x: number;
  y: number;
  size: number;
  rotation: number;
}

type DrawAction = StrokeAction | StampAction;

interface Props {
  imageUri: string;
  color: string;
  strokeWidth: number;
  tool: DrawTool | null;
  activeStamp?: string | null;
  onStampPlaced?: () => void;
  disableDraw?: boolean;
  onChange?: (hasItems: boolean) => void;
}

export interface DoodleCanvasRef {
  undo: () => void;
  redo: () => void;
  clear: () => void;
  exportAsJpeg: () => Promise<string | null>;
}

function uint8ToBase64(uint8Array: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < uint8Array.byteLength; i++) {
    binary += String.fromCharCode(uint8Array[i]);
  }
  return btoa(binary);
}

function StampParagraph({ emoji, x, y, size }: { emoji: string; x: number; y: number; size: number }) {
  const para = useMemo(() => {
    const p = Skia.ParagraphBuilder.Make()
      .pushStyle({ fontSize: size })
      .addText(emoji)
      .pop()
      .build();
    p.layout(size * 2);
    return p;
  }, [emoji, size]);

  return <Paragraph paragraph={para} x={x - size * 0.6} y={y - size * 0.6} width={size * 2} />;
}

const DoodleCanvas = forwardRef<DoodleCanvasRef, Props>(
  ({ imageUri, color, strokeWidth, tool, activeStamp, onStampPlaced, disableDraw, onChange }, ref) => {
    const image = useImage(imageUri);
    const img_map_pin            = useImage(IMAGE_STAMP_SOURCES['map_pin']);
    const img_speech_bubble_here = useImage(IMAGE_STAMP_SOURCES['speech_bubble_here']);
    const img_recommended        = useImage(IMAGE_STAMP_SOURCES['recommended']);
    const img_route_pins         = useImage(IMAGE_STAMP_SOURCES['route_pins']);
    const img_camera_click       = useImage(IMAGE_STAMP_SOURCES['camera_click']);
    const img_heart_face         = useImage(IMAGE_STAMP_SOURCES['heart_face']);
    const img_like_bubble        = useImage(IMAGE_STAMP_SOURCES['like_bubble']);
    const img_phone_heart        = useImage(IMAGE_STAMP_SOURCES['phone_heart']);
    const img_shooting_star      = useImage(IMAGE_STAMP_SOURCES['shooting_star']);
    const img_sparkles           = useImage(IMAGE_STAMP_SOURCES['sparkles']);
    const loadedImages: Record<string, SkImage | null> = {
      map_pin:            img_map_pin,
      speech_bubble_here: img_speech_bubble_here,
      recommended:        img_recommended,
      route_pins:         img_route_pins,
      camera_click:       img_camera_click,
      heart_face:         img_heart_face,
      like_bubble:        img_like_bubble,
      phone_heart:        img_phone_heart,
      shooting_star:      img_shooting_star,
      sparkles:           img_sparkles,
    };

    const canvasRef = useCanvasRef();
    const [history, setHistory] = useState<DrawAction[]>([]);
    const [future, setFuture] = useState<DrawAction[]>([]);
    const currentPath = useRef<SkPath | null>(null);
    const [canvasHeight, setCanvasHeight] = useState(0);

    const historyRef = useRef(history);
    historyRef.current = history;
    const dragIdxRef = useRef<number | null>(null);
    const pinchIdxRef = useRef<number | null>(null);
    const rotateIdxRef = useRef<number | null>(null);
    const stampOrigPos = useRef({ x: 0, y: 0 });
    const stampOrigSize = useRef(0);
    const stampWasDragged = useRef(false);
    const pinchStartSize = useRef(0);
    const rotStartAngle = useRef(0);
    const skipDrawRef = useRef(false);

    const [isDraggingStamp, setIsDraggingStamp] = useState(false);
    const [isOverTrash, setIsOverTrash] = useState(false);
    const isOverTrashRef = useRef(false);

    const vpRef = useRef({ scale: 1, x: 0, y: 0 });
    const [vpState, setVpState] = useState({ scale: 1, x: 0, y: 0 });
    const vpPanStartRef = useRef({ x: 0, y: 0 });
    const vpBaseScaleRef = useRef(1);
    const canvasHeightRef = useRef(0);
    const setVp = (v: { scale: number; x: number; y: number }) => { vpRef.current = v; setVpState(v); };
    const sc = (sx: number, sy: number) => {
      const { scale: s, x: tx, y: ty } = vpRef.current;
      if (s === 1 && tx === 0 && ty === 0) return { x: sx, y: sy };
      const H = canvasHeightRef.current;
      return {
        x: (sx - tx - SCREEN_WIDTH / 2) / s + SCREEN_WIDTH / 2,
        y: (sy - ty - H / 2) / s + H / 2,
      };
    };

    const onLayout = (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      setCanvasHeight(h);
      canvasHeightRef.current = h;
    };

    useImperativeHandle(ref, () => ({
      undo: () => {
        if (history.length === 0) return;
        const last = history[history.length - 1];
        setHistory((prev) => prev.slice(0, -1));
        setFuture((prev) => [...prev, last]);
        onChange?.(history.length - 1 > 0);
      },
      redo: () => {
        if (future.length === 0) return;
        const last = future[future.length - 1];
        setFuture((prev) => prev.slice(0, -1));
        setHistory((prev) => [...prev, last]);
        onChange?.(true);
      },
      clear: () => { setFuture([]); setHistory([]); onChange?.(false); },
      exportAsJpeg: async (): Promise<string | null> => {
        const snapshot = canvasRef.current?.makeImageSnapshot();
        if (!snapshot) return null;
        const bytes = snapshot.encodeToBytes(ImageFormat.JPEG, 85);
        const base64 = uint8ToBase64(bytes);
        const uri = `${FileSystem.cacheDirectory}doodle_${Date.now()}.jpg`;
        await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
        return uri;
      },
    }));

    const TRASH_X = SCREEN_WIDTH / 2;
    const TRASH_R = 56;
    const SHRINK_ZONE = 120;

    const findStampAt = (x: number, y: number) => {
      const h = historyRef.current;
      for (let i = h.length - 1; i >= 0; i--) {
        const a = h[i];
        if (a.type !== 'stamp') continue;
        if (Math.hypot(x - a.x, y - a.y) <= a.size / 2 + 16) return i;
      }
      return -1;
    };

    // 꾹 눌러서 스탬프 드래그
    const stampDragPan = Gesture.Pan()
      .runOnJS(true)
      .minPointers(1)
      .maxPointers(1)
      .enabled(!activeStamp)
      .onBegin((e) => {
        const { x, y } = sc(e.x, e.y);
        const found = findStampAt(x, y);
        if (found < 0) return;
        const stamp = historyRef.current[found] as StampAction;
        dragIdxRef.current = found;
        stampOrigPos.current = { x: stamp.x, y: stamp.y };
        stampOrigSize.current = stamp.size;
        stampWasDragged.current = false;
        setIsDraggingStamp(true);
      })
      .onUpdate((e) => {
        const idx = dragIdxRef.current;
        if (idx === null) return;
        const vpScale = vpRef.current.scale;
        const newX = stampOrigPos.current.x + e.translationX / vpScale;
        const newY = stampOrigPos.current.y + e.translationY / vpScale;
        const trashCanvas = sc(TRASH_X, canvasHeightRef.current - 80);
        const trashR = TRASH_R / vpScale;
        const shrinkZone = SHRINK_ZONE / vpScale;
        const dist = Math.hypot(newX - trashCanvas.x, newY - trashCanvas.y);
        const over = dist < trashR;

        const shrink = dist < shrinkZone ? Math.max(0.2, dist / shrinkZone) : 1;
        const displaySize = stampOrigSize.current * shrink;

        stampWasDragged.current = true;
        unstable_batchedUpdates(() => {
          if (over !== isOverTrashRef.current) {
            isOverTrashRef.current = over;
            setIsOverTrash(over);
          }
          setHistory((prev) => {
            const next = [...prev];
            next[idx] = { ...next[idx] as StampAction, x: newX, y: newY, size: displaySize };
            return next;
          });
        });
      })
      .onEnd(() => {
        const idx = dragIdxRef.current;
        if (isOverTrashRef.current && idx !== null) {
          setHistory((prev) => prev.filter((_, i) => i !== idx));
        } else if (idx !== null && stampWasDragged.current) {
          setHistory((prev) => {
            const next = [...prev];
            if (next[idx]?.type === 'stamp') {
              next[idx] = { ...next[idx] as StampAction, size: stampOrigSize.current };
            }
            return next;
          });
        }
        dragIdxRef.current = null;
        isOverTrashRef.current = false;
        unstable_batchedUpdates(() => {
          setIsOverTrash(false);
          setIsDraggingStamp(false);
        });
      })
      .onFinalize(() => {
        dragIdxRef.current = null;
        isOverTrashRef.current = false;
        unstable_batchedUpdates(() => {
          setIsOverTrash(false);
          setIsDraggingStamp(false);
        });
      });

    // 그리기 (단일 손가락만)
    const pan = Gesture.Pan()
      .runOnJS(true)
      .minPointers(1)
      .maxPointers(1)
      .enabled(!activeStamp && !disableDraw)
      .onBegin((e) => {
        const { x, y } = sc(e.x, e.y);
        if (findStampAt(x, y) >= 0) {
          skipDrawRef.current = true;
          return;
        }
        if (!tool) { skipDrawRef.current = true; return; }
        skipDrawRef.current = false;
        const path = Skia.Path.Make();
        path.moveTo(x, y);
        currentPath.current = path;
        setFuture([]);
        setHistory((prev) => [...prev, { type: 'stroke', path, color, strokeWidth, tool }]);
        onChange?.(true);
      })
      .onUpdate((e) => {
        if (skipDrawRef.current || !currentPath.current) return;
        const { x, y } = sc(e.x, e.y);
        currentPath.current.lineTo(x, y);
        const snapshot = currentPath.current.copy();
        setHistory((prev) => {
          const next = [...prev];
          next[next.length - 1] = { ...next[next.length - 1] as StrokeAction, path: snapshot };
          return next;
        });
      })
      .onFinalize((_, success) => {
        if (!success && !skipDrawRef.current && currentPath.current) {
          // 두 번째 손가락이 올라오며 제스처 취소 → 미완성 선 제거
          setHistory((prev) => prev.slice(0, -1));
        }
        skipDrawRef.current = false;
        currentPath.current = null;
      });

    // 스탬프 찍기 (탭 한 번 = 스탬프 하나, 자동 해제)
    const tap = Gesture.Tap()
      .runOnJS(true)
      .enabled(!!activeStamp)
      .onEnd((e) => {
        if (!activeStamp) return;
        const { x, y } = sc(e.x, e.y);
        setFuture([]);
        setHistory((prev) => [...prev, {
          type: 'stamp',
          emoji: activeStamp,
          x, y,
          size: 80,
          rotation: 0,
        }]);
        onChange?.(true);
        setTimeout(() => onStampPlaced?.(), 0);
      });

    // 두 손가락 핀치 → 스탬프 크기 OR 캔버스 줌
    const pinch = Gesture.Pinch()
      .runOnJS(true)
      .onBegin((e) => {
        const { x, y } = sc(e.focalX, e.focalY);
        const found = findStampAt(x, y);
        if (found < 0) {
          pinchIdxRef.current = -999;
          vpBaseScaleRef.current = vpRef.current.scale;
          return;
        }
        pinchIdxRef.current = found;
        pinchStartSize.current = (historyRef.current[found] as StampAction).size;
      })
      .onUpdate((e) => {
        if (pinchIdxRef.current === -999) {
          const newScale = Math.max(1, Math.min(5, vpBaseScaleRef.current * e.scale));
          setVp({ ...vpRef.current, scale: newScale });
          return;
        }
        const idx = pinchIdxRef.current;
        if (idx === null) return;
        setHistory((prev) => {
          const next = [...prev];
          next[idx] = { ...next[idx] as StampAction, size: Math.max(20, Math.min(300, pinchStartSize.current * e.scale)) };
          return next;
        });
      })
      .onEnd(() => {
        if (pinchIdxRef.current === -999 && vpRef.current.scale <= 1.05) {
          setVp({ scale: 1, x: 0, y: 0 });
        }
        pinchIdxRef.current = null;
      });

    // 두 손가락 회전
    const rotate = Gesture.Rotation()
      .runOnJS(true)
      .onBegin((e) => {
        const { x, y } = sc(e.anchorX, e.anchorY);
        const found = findStampAt(x, y);
        if (found < 0) return;
        rotateIdxRef.current = found;
        rotStartAngle.current = (historyRef.current[found] as StampAction).rotation;
      })
      .onUpdate((e) => {
        const idx = rotateIdxRef.current;
        if (idx === null) return;
        setHistory((prev) => {
          const next = [...prev];
          next[idx] = { ...next[idx] as StampAction, rotation: rotStartAngle.current + e.rotation };
          return next;
        });
      })
      .onEnd(() => { rotateIdxRef.current = null; });

    // 두 손가락 패닝 → 캔버스 이동 (줌 상태에서)
    const vpPan = Gesture.Pan()
      .runOnJS(true)
      .minPointers(2)
      .maxPointers(2)
      .onStart(() => {
        vpPanStartRef.current = { x: vpRef.current.x, y: vpRef.current.y };
      })
      .onUpdate(e => {
        if (vpRef.current.scale <= 1) return;
        const s = vpRef.current.scale;
        const maxOff = (s - 1) * SCREEN_WIDTH * 0.6;
        setVp({
          ...vpRef.current,
          x: Math.max(-maxOff, Math.min(maxOff, vpPanStartRef.current.x + e.translationX)),
          y: Math.max(-maxOff, Math.min(maxOff, vpPanStartRef.current.y + e.translationY)),
        });
      });

    const gesture = Gesture.Simultaneous(
      stampDragPan,
      vpPan,
      pan,
      tap,
      pinch,
      rotate,
    );

    return (
      <GestureDetector gesture={gesture}>
        <View style={styles.container} onLayout={onLayout}>
          {/* 휴지통 */}
          {isDraggingStamp && (
            <View pointerEvents="none" style={styles.trashContainer}>
              <View style={[
                styles.trashCircle,
                isOverTrash && styles.trashCircleActive,
              ]}>
                <Text style={{ fontSize: 24 }}>🗑️</Text>
              </View>
            </View>
          )}

          <View style={[styles.canvasWrapper, {
            transform: [
              { translateX: vpState.x },
              { translateY: vpState.y },
              { scale: vpState.scale },
            ]
          }]}>
          <Canvas ref={canvasRef} style={styles.canvas}>
            {image && canvasHeight > 0 && (
              <SkiaImage image={image} x={0} y={0} width={SCREEN_WIDTH} height={canvasHeight} fit="cover" />
            )}
            <Group layer>
              {history.map((action, i) => {
                if (action.type === 'stroke') {
                  const { widthMult, opacity } = TOOL_STYLE[action.tool];
                  return (
                    <Path
                      key={i}
                      path={action.path}
                      color={action.tool === 'eraser' ? 'white' : action.color}
                      style="stroke"
                      strokeWidth={action.strokeWidth * widthMult}
                      strokeCap="round"
                      strokeJoin="round"
                      blendMode={action.tool === 'eraser' ? 'clear' : 'srcOver'}
                      opacity={opacity}
                    />
                  );
                }
                if (action.emoji.startsWith('img:')) {
                  const key = action.emoji.slice(4);
                  const img = loadedImages[key];
                  if (!img) return null;
                  return (
                    <Group key={i} transform={[
                      { translateX: action.x }, { translateY: action.y },
                      { rotate: action.rotation },
                      { translateX: -action.x }, { translateY: -action.y },
                    ]}>
                      <SkiaImage
                        image={img}
                        x={action.x - action.size / 2}
                        y={action.y - action.size / 2}
                        width={action.size}
                        height={action.size}
                      />
                    </Group>
                  );
                }
                return (
                  <Group key={i} transform={[
                    { translateX: action.x }, { translateY: action.y },
                    { rotate: action.rotation },
                    { translateX: -action.x }, { translateY: -action.y },
                  ]}>
                    <StampParagraph emoji={action.emoji} x={action.x} y={action.y} size={action.size} />
                  </Group>
                );
              })}
            </Group>
          </Canvas>
          </View>
        </View>
      </GestureDetector>
    );
  }
);

export default DoodleCanvas;

const styles = StyleSheet.create({
  container: { flex: 1, width: SCREEN_WIDTH },
  canvasWrapper: { flex: 1, width: SCREEN_WIDTH },
  canvas: { flex: 1 },
  trashContainer: {
    position: 'absolute',
    bottom: 60,
    alignSelf: 'center',
    zIndex: 20,
  },
  trashCircle: {
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: 'rgba(20,20,20,0.8)',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35, shadowRadius: 8, elevation: 10,
  },
  trashCircleActive: {
    backgroundColor: '#FF4757',
  },
});
