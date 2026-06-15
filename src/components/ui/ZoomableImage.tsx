import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View, ActivityIndicator } from 'react-native';
import {
  PinchGestureHandler,
  PanGestureHandler,
  TapGestureHandler,
  LongPressGestureHandler,
  State,
  PinchGestureHandlerGestureEvent,
  PinchGestureHandlerStateChangeEvent,
  PanGestureHandlerGestureEvent,
  PanGestureHandlerStateChangeEvent,
  TapGestureHandlerStateChangeEvent,
  LongPressGestureHandlerStateChangeEvent,
} from 'react-native-gesture-handler';
import { screenWidth, screenHeight } from '@/utils/screen';
import useCachedImage from '@/hooks/useCachedImage';

const MIN_SCALE = 0.5;
const MAX_SCALE = 3;
const DOUBLE_TAP_SCALE = 2;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

interface Props {
  url: string;
  active: boolean; // 是否为当前显示的页，切走时复位缩放/位移
  onRequestClose: () => void;
  onLongPress: () => void;
  onZoomChange: (zoomed: boolean) => void;
}

/**
 * 单张全屏图片：支持双指缩放(0.5x~3x)、缩放后拖动、双击放大/还原、单击关闭、长按触发菜单。
 * 全程使用非 native driver 的 Animated，避免 gesture-handler v1 下 native/JS 驱动混用的问题。
 */
const ZoomableImage: React.FC<Props> = ({ url, active, onRequestClose, onLongPress, onZoomChange }) => {
  const { source, loading } = useCachedImage(url);

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const lastScale = useRef(1);
  const lastTranslate = useRef({ x: 0, y: 0 });
  const [zoomed, setZoomed] = useState(false);

  const pinchRef = useRef<any>(null);
  const panRef = useRef<any>(null);
  const doubleTapRef = useRef<any>(null);

  const spring = (value: Animated.Value, toValue: number) =>
    Animated.spring(value, { toValue, useNativeDriver: false });

  const resetTranslate = () => {
    lastTranslate.current = { x: 0, y: 0 };
    Animated.parallel([spring(translateX, 0), spring(translateY, 0)]).start();
  };

  const setZoomState = (next: boolean) => {
    setZoomed(next);
    onZoomChange(next);
  };

  // 切到其它页时复位
  useEffect(() => {
    if (!active) {
      lastScale.current = 1;
      lastTranslate.current = { x: 0, y: 0 };
      scaleAnim.setValue(1);
      translateX.setValue(0);
      translateY.setValue(0);
      if (zoomed) {
        setZoomed(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const onPinchEvent = (e: PinchGestureHandlerGestureEvent) => {
    scaleAnim.setValue(clamp(lastScale.current * e.nativeEvent.scale, MIN_SCALE, MAX_SCALE));
  };

  const onPinchStateChange = (e: PinchGestureHandlerStateChangeEvent) => {
    if (e.nativeEvent.oldState === State.ACTIVE) {
      let next = clamp(lastScale.current * e.nativeEvent.scale, MIN_SCALE, MAX_SCALE);
      if (next < 1) {
        next = 1;
        spring(scaleAnim, 1).start();
        resetTranslate();
      }
      lastScale.current = next;
      setZoomState(next > 1.01);
    }
  };

  const onPanEvent = (e: PanGestureHandlerGestureEvent) => {
    if (lastScale.current <= 1) {
      return;
    }
    translateX.setValue(lastTranslate.current.x + e.nativeEvent.translationX);
    translateY.setValue(lastTranslate.current.y + e.nativeEvent.translationY);
  };

  const onPanStateChange = (e: PanGestureHandlerStateChangeEvent) => {
    if (e.nativeEvent.oldState === State.ACTIVE) {
      const maxX = (screenWidth * (lastScale.current - 1)) / 2;
      const maxY = (screenHeight * (lastScale.current - 1)) / 2;
      const nx = clamp(lastTranslate.current.x + e.nativeEvent.translationX, -maxX, maxX);
      const ny = clamp(lastTranslate.current.y + e.nativeEvent.translationY, -maxY, maxY);
      lastTranslate.current = { x: nx, y: ny };
      Animated.parallel([spring(translateX, nx), spring(translateY, ny)]).start();
    }
  };

  const onDoubleTap = (e: TapGestureHandlerStateChangeEvent) => {
    if (e.nativeEvent.state !== State.ACTIVE) {
      return;
    }
    if (lastScale.current > 1) {
      lastScale.current = 1;
      spring(scaleAnim, 1).start();
      resetTranslate();
      setZoomState(false);
    } else {
      lastScale.current = DOUBLE_TAP_SCALE;
      spring(scaleAnim, DOUBLE_TAP_SCALE).start();
      setZoomState(true);
    }
  };

  const onSingleTap = (e: TapGestureHandlerStateChangeEvent) => {
    if (e.nativeEvent.state === State.ACTIVE) {
      onRequestClose();
    }
  };

  const onLongPressStateChange = (e: LongPressGestureHandlerStateChangeEvent) => {
    if (e.nativeEvent.state === State.ACTIVE) {
      onLongPress();
    }
  };

  return (
    <View style={styles.page}>
      <TapGestureHandler waitFor={doubleTapRef} numberOfTaps={1} onHandlerStateChange={onSingleTap}>
        <TapGestureHandler ref={doubleTapRef} numberOfTaps={2} onHandlerStateChange={onDoubleTap}>
          <LongPressGestureHandler minDurationMs={400} onHandlerStateChange={onLongPressStateChange}>
            <PinchGestureHandler
              ref={pinchRef}
              simultaneousHandlers={panRef}
              onGestureEvent={onPinchEvent}
              onHandlerStateChange={onPinchStateChange}
            >
              <Animated.View style={styles.page}>
                <PanGestureHandler
                  ref={panRef}
                  simultaneousHandlers={pinchRef}
                  enabled={zoomed}
                  minPointers={1}
                  maxPointers={1}
                  onGestureEvent={onPanEvent}
                  onHandlerStateChange={onPanStateChange}
                >
                  <Animated.View style={styles.page}>
                    <Animated.Image
                      source={source}
                      resizeMode="contain"
                      style={[
                        styles.image,
                        { transform: [{ translateX }, { translateY }, { scale: scaleAnim }] },
                      ]}
                    />
                  </Animated.View>
                </PanGestureHandler>
              </Animated.View>
            </PinchGestureHandler>
          </LongPressGestureHandler>
        </TapGestureHandler>
      </TapGestureHandler>
      {loading && (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color="#ffffff" />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  page: {
    width: screenWidth,
    height: screenHeight,
  },
  image: {
    width: screenWidth,
    height: screenHeight,
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default ZoomableImage;
