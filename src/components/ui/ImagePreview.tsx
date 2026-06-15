import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  PanResponder,
  Animated,
  Dimensions,
  ActivityIndicator,
  Platform,
  ActionSheetIOS,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import Icon from 'react-native-vector-icons/AntDesign';
import { rpx } from '@/utils/screen';
import { saveToAlbum } from '@/utils/saveToAlbum';
import { imageCacheManager } from '@/utils/imageCache';

interface ImageItem {
  uri: string;
  width?: number;
  height?: number;
}

interface ImagePreviewProps {
  visible: boolean;
  images: ImageItem[];
  initialIndex: number;
  onClose: () => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const MIN_SCALE = 0.5;
const MAX_SCALE = 3;

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

function touchDistance(t1: { pageX: number; pageY: number }, t2: { pageX: number; pageY: number }): number {
  return Math.hypot(t2.pageX - t1.pageX, t2.pageY - t1.pageY);
}

function maxPan(imageDim: number, screenDim: number, scale: number): number {
  return Math.max(0, (imageDim * scale - screenDim) / 2);
}

function fitImageSize(item: ImageItem): { width: number; height: number } {
  if (!item.width || !item.height) return { width: SCREEN_W, height: SCREEN_W };
  const ratio = item.width / item.height;
  const screenRatio = SCREEN_W / SCREEN_H;
  if (ratio > screenRatio) {
    return { width: SCREEN_W, height: SCREEN_W / ratio };
  }
  return { width: SCREEN_H * ratio, height: SCREEN_H };
}

const ImagePreview: React.FC<ImagePreviewProps> = ({ visible, images, initialIndex, onClose }) => {
  // 手势 refs
  const scaleRef = useRef(1);
  const txRef = useRef(0);
  const tyRef = useRef(0);
  const savedTxRef = useRef(0);
  const savedTyRef = useRef(0);
  const initPinchDist = useRef(0);
  const initPinchScale = useRef(1);
  const swipeXRef = useRef(0);
  const swipeActiveRef = useRef(false);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapTimeRef = useRef(0);
  const grantTimeRef = useRef(0);

  // 用于 PanResponder 闭包的最新值引用
  const currentIndexRef = useRef(0);
  const imagesRef = useRef<ImageItem[]>([]);
  const onCloseRef = useRef(onClose);
  const isSavingRef = useRef(false);

  // 每次渲染同步最新值到 ref
  currentIndexRef.current = initialIndex; // 由 useState 管理
  imagesRef.current = images;
  onCloseRef.current = onClose;

  // React 状态
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  // 同步 currentIndex 到 ref
  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  useEffect(() => {
    isSavingRef.current = isSaving;
  }, [isSaving]);

  // 动画值
  const aScale = useRef(new Animated.Value(1)).current;
  const aTx = useRef(new Animated.Value(0)).current;
  const aTy = useRef(new Animated.Value(0)).current;
  const aSwipeX = useRef(new Animated.Value(0)).current;
  const aOpacity = useRef(new Animated.Value(1)).current;

  const resetAll = useCallback(() => {
    scaleRef.current = 1;
    txRef.current = 0;
    tyRef.current = 0;
    swipeXRef.current = 0;
    swipeActiveRef.current = false;
    aScale.setValue(1);
    aTx.setValue(0);
    aTy.setValue(0);
    aSwipeX.setValue(0);
    aOpacity.setValue(1);
  }, [aScale, aTx, aTy, aSwipeX, aOpacity]);

  // visible 变化时重置
  useEffect(() => {
    if (visible) {
      setCurrentIndex(initialIndex);
      currentIndexRef.current = initialIndex;
      resetAll();
    }
  }, [visible, initialIndex, resetAll]);

  // 相邻图片预热
  useEffect(() => {
    if (visible && images.length > 0) {
      imageCacheManager.warmAdjacent(
        images.map((i) => i.uri),
        currentIndex
      );
    }
  }, [visible, currentIndex, images]);

  const springTo = (val: Animated.Value, to: number) => {
    Animated.spring(val, { toValue: to, useNativeDriver: true, friction: 7, tension: 50 }).start();
  };

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 1500);
  };

  // 长按保存 (通过 ref 调用, 避免 PanResponder 闭包问题)
  const doLongPress = useCallback(() => {
    if (isSavingRef.current) return;
    const idx = currentIndexRef.current;
    const imgs = imagesRef.current;
    if (!imgs[idx]) return;

    const save = async () => {
      setIsSaving(true);
      const ok = await saveToAlbum(imgs[idx].uri);
      setIsSaving(false);
      showToast(ok ? '已保存到相册' : '保存失败');
    };

    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['保存图片', '取消'], cancelButtonIndex: 1 },
        (buttonIdx) => buttonIdx === 0 && save()
      );
    } else {
      save();
    }
  }, []);

  // 双击缩放 (通过 ref 调用)
  const doDoubleTap = useCallback(
    (tapX: number, tapY: number) => {
      if (scaleRef.current > 1) {
        scaleRef.current = 1;
        txRef.current = 0;
        tyRef.current = 0;
        springTo(aScale, 1);
        springTo(aTx, 0);
        springTo(aTy, 0);
      } else {
        const targetScale = 2;
        scaleRef.current = targetScale;
        const imgs = imagesRef.current;
        const idx = currentIndexRef.current;
        const imgSize = fitImageSize(imgs[idx] || { uri: '' });
        const newTx = clamp(
          (SCREEN_W / 2 - tapX) * (targetScale - 1),
          -maxPan(imgSize.width, SCREEN_W, targetScale),
          maxPan(imgSize.width, SCREEN_W, targetScale)
        );
        const newTy = clamp(
          (SCREEN_H / 2 - tapY) * (targetScale - 1),
          -maxPan(imgSize.height, SCREEN_H, targetScale),
          maxPan(imgSize.height, SCREEN_H, targetScale)
        );
        txRef.current = newTx;
        tyRef.current = newTy;
        springTo(aScale, targetScale);
        springTo(aTx, newTx);
        springTo(aTy, newTy);
      }
    },
    [aScale, aTx, aTy]
  );

  // PanResponder - 所有回调通过 ref 获取最新值
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > 3 || Math.abs(gs.dy) > 3,

      onPanResponderGrant: (evt) => {
        const touches = (evt.nativeEvent as any).touches || [evt.nativeEvent];
        grantTimeRef.current = Date.now();

        if (touches.length >= 2) {
          initPinchDist.current = touchDistance(touches[0], touches[1]);
          initPinchScale.current = scaleRef.current;
        } else {
          savedTxRef.current = txRef.current;
          savedTyRef.current = tyRef.current;
        }

        longPressTimerRef.current = setTimeout(() => {
          longPressTimerRef.current = null;
          doLongPress();
        }, 600);
      },

      onPanResponderMove: (evt, gs) => {
        const touches = (evt.nativeEvent as any).touches || [evt.nativeEvent];

        if (Math.abs(gs.dx) > 10 || Math.abs(gs.dy) > 10) {
          if (longPressTimerRef.current) {
            clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
          }
        }

        if (touches.length >= 2) {
          // 双指缩放
          const dist = touchDistance(touches[0], touches[1]);
          const newScale = clamp(initPinchScale.current * (dist / initPinchDist.current), MIN_SCALE, MAX_SCALE);
          scaleRef.current = newScale;
          aScale.setValue(newScale);
          return;
        }

        if (scaleRef.current > 1.05) {
          // 缩放状态: 平移
          const imgs = imagesRef.current;
          const idx = currentIndexRef.current;
          const imgSize = fitImageSize(imgs[idx] || { uri: '' });
          const newTx = clamp(
            savedTxRef.current + gs.dx,
            -maxPan(imgSize.width, SCREEN_W, scaleRef.current),
            maxPan(imgSize.width, SCREEN_W, scaleRef.current)
          );
          const newTy = clamp(
            savedTyRef.current + gs.dy,
            -maxPan(imgSize.height, SCREEN_H, scaleRef.current),
            maxPan(imgSize.height, SCREEN_H, scaleRef.current)
          );
          txRef.current = newTx;
          tyRef.current = newTy;
          aTx.setValue(newTx);
          aTy.setValue(newTy);
        } else {
          // 1x状态: 水平滑动 or 下拉关闭
          if (Math.abs(gs.dx) > Math.abs(gs.dy) * 1.5) {
            swipeActiveRef.current = true;
            swipeXRef.current = gs.dx;
            aSwipeX.setValue(gs.dx);
          } else if (gs.dy > 0) {
            tyRef.current = gs.dy;
            aTy.setValue(gs.dy);
            aOpacity.setValue(Math.max(0.3, 1 - gs.dy / SCREEN_H));
          }
        }
      },

      onPanResponderRelease: (evt, gs) => {
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }

        const elapsed = Date.now() - grantTimeRef.current;
        const moveDistance = Math.hypot(gs.dx, gs.dy);

        // 双击检测
        if (moveDistance < 15 && elapsed < 300) {
          const now = Date.now();
          if (now - lastTapTimeRef.current < 300) {
            doDoubleTap(evt.nativeEvent.locationX, evt.nativeEvent.locationY);
            lastTapTimeRef.current = 0;
            return;
          }
          lastTapTimeRef.current = now;
        }

        // 缩放 < 1 回弹
        if (scaleRef.current < 1) {
          scaleRef.current = 1;
          txRef.current = 0;
          tyRef.current = 0;
          springTo(aScale, 1);
          springTo(aTx, 0);
          springTo(aTy, 0);
          return;
        }

        // 左右滑动切换
        if (swipeActiveRef.current) {
          swipeActiveRef.current = false;
          const threshold = SCREEN_W * 0.25;
          const velocityThreshold = 0.5;

          if (Math.abs(swipeXRef.current) > threshold || Math.abs(gs.vx) > velocityThreshold) {
            const dir = swipeXRef.current > 0 ? -1 : 1;
            const idx = currentIndexRef.current;
            const imgs = imagesRef.current;
            const nextIdx = idx + dir;

            if (nextIdx >= 0 && nextIdx < imgs.length) {
              Animated.timing(aSwipeX, {
                toValue: dir * SCREEN_W,
                duration: 180,
                useNativeDriver: true,
              }).start(() => {
                setCurrentIndex(nextIdx);
                currentIndexRef.current = nextIdx;
                aSwipeX.setValue(0);
                // 重置缩放状态
                scaleRef.current = 1;
                txRef.current = 0;
                tyRef.current = 0;
                aScale.setValue(1);
                aTx.setValue(0);
                aTy.setValue(0);
                imageCacheManager.warmAdjacent(
                  imgs.map((i) => i.uri),
                  nextIdx
                );
              });
              return;
            }
          }
          springTo(aSwipeX, 0);
          swipeXRef.current = 0;
          return;
        }

        // 下拉关闭
        if (gs.dy > 100 && scaleRef.current <= 1.05) {
          Animated.timing(aTy, {
            toValue: SCREEN_H,
            duration: 200,
            useNativeDriver: true,
          }).start(() => {
            scaleRef.current = 1;
            txRef.current = 0;
            tyRef.current = 0;
            swipeXRef.current = 0;
            swipeActiveRef.current = false;
            aScale.setValue(1);
            aTx.setValue(0);
            aTy.setValue(0);
            aSwipeX.setValue(0);
            aOpacity.setValue(1);
            onCloseRef.current();
          });
          return;
        }

        // 回弹
        springTo(aTy, 0);
        springTo(aOpacity, 1);
      },

      onPanResponderTerminate: () => {
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
      },
    })
  ).current;

  // 关闭处理
  const handleClose = useCallback(() => {
    Animated.timing(aOpacity, { toValue: 0, duration: 150, useNativeDriver: true }).start(() => {
      resetAll();
      onClose();
    });
  }, [aOpacity, onClose, resetAll]);

  // 提前返回避免空渲染
  if (!visible || images.length === 0) return null;

  const currentItem = images[currentIndex];
  if (!currentItem) return null;

  const imgSize = fitImageSize(currentItem);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose} statusBarTranslucent>
      <View style={styles.overlay}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: aOpacity }]} />

        {images.length > 1 && (
          <View style={styles.indicator}>
            <Text style={styles.indicatorText}>
              {currentIndex + 1} / {images.length}
            </Text>
          </View>
        )}

        <TouchableOpacity style={styles.closeBtn} onPress={handleClose} activeOpacity={0.7}>
          <Icon name="close" size={rpx(22)} color="#fff" />
        </TouchableOpacity>

        <Animated.View
          {...panResponder.panHandlers}
          style={[styles.swipeContainer, { transform: [{ translateX: aSwipeX }] }]}
        >
          <Animated.View
            style={[
              styles.imageWrap,
              {
                width: imgSize.width,
                height: imgSize.height,
                transform: [{ translateX: aTx }, { translateY: aTy }, { scale: aScale }],
              },
            ]}
          >
            <FastImage
              source={{
                uri: currentItem.uri,
                priority: FastImage.priority.high,
                cache: FastImage.cacheControl.immutable,
              }}
              style={styles.image}
              resizeMode={FastImage.resizeMode.contain}
              onLoadStart={() => setIsLoading(true)}
              onLoadEnd={() => setIsLoading(false)}
            />
          </Animated.View>
        </Animated.View>

        {isLoading && (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color="#fff" />
          </View>
        )}

        {isSaving && (
          <View style={styles.savingWrap}>
            <ActivityIndicator size="large" color="#fff" />
            <Text style={styles.savingText}>保存中...</Text>
          </View>
        )}

        {!!toastMsg && (
          <View style={styles.toastWrap}>
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#000',
  },
  backdrop: {
    backgroundColor: '#000',
  },
  indicator: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 54 : 40,
    alignSelf: 'center',
    zIndex: 10,
    paddingHorizontal: rpx(12),
    paddingVertical: rpx(4),
    borderRadius: rpx(12),
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  indicatorText: {
    color: '#fff',
    fontSize: rpx(14),
  },
  closeBtn: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 48 : 34,
    left: rpx(16),
    zIndex: 10,
    width: rpx(36),
    height: rpx(36),
    borderRadius: rpx(18),
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  swipeContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageWrap: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  loadingWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  savingWrap: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  savingText: {
    color: '#fff',
    fontSize: rpx(14),
    marginTop: rpx(8),
  },
  toastWrap: {
    position: 'absolute',
    bottom: 80,
    alignSelf: 'center',
    paddingHorizontal: rpx(20),
    paddingVertical: rpx(10),
    borderRadius: rpx(20),
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  toastText: {
    color: '#fff',
    fontSize: rpx(14),
  },
});

export default ImagePreview;
