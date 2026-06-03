import { useRef, useState, useImperativeHandle, forwardRef, useMemo } from 'react';
import { StyleSheet, View, Dimensions, LayoutChangeEvent } from 'react-native';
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
  ImageFormat,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as FileSystem from 'expo-file-system/legacy';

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
}

type DrawAction = StrokeAction | StampAction;

interface Props {
  imageUri: string;
  color: string;
  strokeWidth: number;
  tool: DrawTool;
  activeStamp?: string | null;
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

// Stamp rendered inside Skia Canvas using Paragraph API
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
  ({ imageUri, color, strokeWidth, tool, activeStamp }, ref) => {
    const image = useImage(imageUri);
    const canvasRef = useCanvasRef();
    const [history, setHistory] = useState<DrawAction[]>([]);
    const [future, setFuture] = useState<DrawAction[]>([]);
    const currentPath = useRef<SkPath | null>(null);
    const [canvasHeight, setCanvasHeight] = useState(0);

    const onLayout = (e: LayoutChangeEvent) => setCanvasHeight(e.nativeEvent.layout.height);

    useImperativeHandle(ref, () => ({
      undo: () => {
        setHistory((prev) => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          setFuture((f) => [...f, last]);
          return prev.slice(0, -1);
        });
      },
      redo: () => {
        setFuture((prev) => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          setHistory((h) => [...h, last]);
          return prev.slice(0, -1);
        });
      },
      clear: () => { setFuture([]); setHistory([]); },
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

    // 그리기 제스처 (stamp 모드가 아닐 때)
    const pan = Gesture.Pan()
      .runOnJS(true)
      .enabled(!activeStamp)
      .onBegin((e) => {
        const path = Skia.Path.Make();
        path.moveTo(e.x, e.y);
        currentPath.current = path;
        setFuture([]);
        setHistory((prev) => [...prev, { type: 'stroke', path, color, strokeWidth, tool }]);
      })
      .onUpdate((e) => {
        if (!currentPath.current) return;
        currentPath.current.lineTo(e.x, e.y);
        setHistory((prev) => {
          const next = [...prev];
          next[next.length - 1] = { ...next[next.length - 1] as StrokeAction, path: currentPath.current! };
          return next;
        });
      })
      .onEnd(() => { currentPath.current = null; });

    // 스탬프 탭 제스처
    const tap = Gesture.Tap()
      .runOnJS(true)
      .enabled(!!activeStamp)
      .onEnd((e) => {
        if (!activeStamp) return;
        setFuture([]);
        setHistory((prev) => [...prev, {
          type: 'stamp',
          emoji: activeStamp,
          x: e.x,
          y: e.y,
          size: strokeWidth * 3.5,
        }]);
      });

    const gesture = Gesture.Race(pan, tap);

    return (
      <GestureDetector gesture={gesture}>
        <View style={styles.container} onLayout={onLayout}>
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
                return (
                  <StampParagraph
                    key={i}
                    emoji={action.emoji}
                    x={action.x}
                    y={action.y}
                    size={action.size}
                  />
                );
              })}
            </Group>
          </Canvas>
        </View>
      </GestureDetector>
    );
  }
);

export default DoodleCanvas;

const styles = StyleSheet.create({
  container: { flex: 1, width: SCREEN_WIDTH },
  canvas: { flex: 1 },
});
