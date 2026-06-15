import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  Platform,
  PermissionsAndroid,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Icon from 'react-native-vector-icons/AntDesign';
import { CameraRoll } from '@react-native-community/cameraroll';
import { screenWidth, rpx } from '@/utils/screen';
import ImageCache from '@/utils/imageCache';
import ZoomableImage from './ZoomableImage';

export interface PreviewImage {
  hash: string;
  url: string;
}

interface Props {
  visible: boolean;
  images: PreviewImage[];
  index: number;
  onClose: () => void;
}

const topInset = Platform.OS === 'android' ? StatusBar.currentHeight || 0 : rpx(40);

/**
 * 全屏图片预览：横向分页切换 + 单页缩放/拖动 + 长按保存到相册。
 * 内容包裹在 GestureHandlerRootView 中，确保手势在 RN Modal 内（尤其 Android）可用。
 */
const ImagePreview: React.FC<Props> = ({ visible, images, index, onClose }) => {
  const scrollRef = useRef<ScrollView | null>(null);
  const [currentIndex, setCurrentIndex] = useState(index);
  const [zoomed, setZoomed] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [toast, setToast] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    toastTimer.current = setTimeout(() => setToast(''), 1500);
  };

  const prefetchNeighbors = (i: number) => {
    const urls = [images[i - 1]?.url, images[i + 1]?.url].filter(Boolean) as string[];
    ImageCache.prefetch(urls);
  };

  useEffect(() => {
    if (visible) {
      setCurrentIndex(index);
      setZoomed(false);
      setMenuVisible(false);
      prefetchNeighbors(index);
      // 等待布局完成后定位到目标图片
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ x: index * screenWidth, y: 0, animated: false });
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, index]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    };
  }, []);

  const onMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / screenWidth);
    if (i !== currentIndex) {
      setCurrentIndex(i);
      setZoomed(false);
      prefetchNeighbors(i);
    }
  };

  const saveToAlbum = async (url: string) => {
    setMenuVisible(false);
    try {
      if (Platform.OS === 'android' && Number(Platform.Version) <= 28) {
        const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE, {
          title: '保存图片',
          message: '需要访问相册以保存图片',
          buttonPositive: '允许',
          buttonNegative: '取消',
        });
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          showToast('未授予相册权限');
          return;
        }
      }
      const path = await ImageCache.getLocalPath(url);
      await CameraRoll.save(path, { type: 'photo' });
      showToast('已保存到相册');
    } catch (e) {
      showToast('保存失败');
    }
  };

  const currentImage = images[currentIndex];

  return (
    <Modal
      transparent
      statusBarTranslucent
      visible={visible}
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible && images.length > 0 && (
        <GestureHandlerRootView style={styles.root}>
          <StatusBar barStyle="light-content" backgroundColor="#000000" />
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            scrollEnabled={!zoomed}
            showsHorizontalScrollIndicator={false}
            contentOffset={{ x: index * screenWidth, y: 0 }}
            onMomentumScrollEnd={onMomentumScrollEnd}
          >
            {images.map((img, i) => (
              <ZoomableImage
                key={img.hash}
                url={img.url}
                active={i === currentIndex}
                onRequestClose={onClose}
                onLongPress={() => setMenuVisible(true)}
                onZoomChange={setZoomed}
              />
            ))}
          </ScrollView>

          <View style={[styles.topBar, { paddingTop: topInset + rpx(8) }]} pointerEvents="box-none">
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="close" size={rpx(24)} color="#ffffff" />
            </TouchableOpacity>
            {images.length > 1 && (
              <Text style={styles.counter}>
                {currentIndex + 1} / {images.length}
              </Text>
            )}
            <View style={styles.placeholder} />
          </View>

          {!!toast && (
            <View style={styles.toast} pointerEvents="none">
              <Text style={styles.toastText}>{toast}</Text>
            </View>
          )}

          {menuVisible && (
            <TouchableOpacity style={styles.menuMask} activeOpacity={1} onPress={() => setMenuVisible(false)}>
              <View style={styles.menu}>
                <TouchableOpacity
                  style={[styles.menuItem, styles.menuItemBorder]}
                  onPress={() => currentImage && saveToAlbum(currentImage.url)}
                >
                  <Text style={styles.menuText}>保存到相册</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.menuItem} onPress={() => setMenuVisible(false)}>
                  <Text style={[styles.menuText, styles.menuCancel]}>取消</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          )}
        </GestureHandlerRootView>
      )}
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: rpx(16),
    paddingBottom: rpx(8),
  },
  counter: {
    color: '#ffffff',
    fontSize: rpx(16),
  },
  placeholder: {
    width: rpx(24),
  },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    top: '45%',
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: rpx(20),
    paddingVertical: rpx(12),
    borderRadius: rpx(8),
  },
  toastText: {
    color: '#ffffff',
    fontSize: rpx(15),
  },
  menuMask: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  menu: {
    backgroundColor: '#ffffff',
    paddingBottom: Platform.OS === 'ios' ? rpx(24) : 0,
  },
  menuItem: {
    height: rpx(52),
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e5e5',
  },
  menuText: {
    fontSize: rpx(17),
    color: '#333333',
  },
  menuCancel: {
    color: '#999999',
  },
});

export default ImagePreview;
