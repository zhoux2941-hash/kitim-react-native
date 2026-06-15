import React from 'react';
import {
  ActivityIndicator,
  Image,
  ImageResizeMode,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import useCachedImage from '@/hooks/useCachedImage';
import color from '@/components/library/style';

interface Props {
  url: string;
  // 尺寸/圆角等布局样式作用于容器，图片填满容器并被裁剪
  style?: StyleProp<ViewStyle>;
  resizeMode?: ImageResizeMode;
  showLoading?: boolean;
}

/**
 * 走三级缓存的图片组件，加载中显示占位与转圈。
 */
const CachedImage: React.FC<Props> = ({ url, style, resizeMode = 'cover', showLoading = true }) => {
  const { source, loading } = useCachedImage(url);

  return (
    <View style={[styles.container, style]}>
      {!!source.uri && <Image source={source} style={styles.image} resizeMode={resizeMode} />}
      {showLoading && loading && (
        <View style={styles.overlay}>
          <ActivityIndicator size="small" color={color.lightGray} />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: '#e5e5e5',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default CachedImage;
