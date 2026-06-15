import React, { useState, memo } from 'react';
import { View, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import FastImage from 'react-native-fast-image';
import Icon from 'react-native-vector-icons/AntDesign';
import { rpx } from '@/utils/screen';
import color from '@/components/library/style';

interface ImageMessageProps {
  uri: string;
  width?: number;
  height?: number;
  onPress: () => void;
}

const MAX_SIZE = rpx(200);
const MIN_SIZE = rpx(80);

function computeThumbnailSize(w?: number, h?: number): { width: number; height: number } {
  if (!w || !h) return { width: MAX_SIZE, height: MAX_SIZE };

  const ratio = w / h;
  if (ratio > 1) {
    const width = Math.min(w, MAX_SIZE);
    return { width, height: Math.max(width / ratio, MIN_SIZE) };
  }
  const height = Math.min(h, MAX_SIZE);
  return { width: Math.max(height * ratio, MIN_SIZE), height };
}

function ImageMessage({ uri, width, height, onPress }: ImageMessageProps) {
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const dims = computeThumbnailSize(width, height);

  if (failed) {
    return (
      <View style={[styles.errorBox, dims]}>
        <Icon name="picture" size={rpx(32)} color="#999" />
      </View>
    );
  }

  return (
    <TouchableOpacity activeOpacity={0.85} onPress={onPress} style={styles.container}>
      <FastImage
        source={{
          uri,
          priority: FastImage.priority.normal,
          cache: FastImage.cacheControl.immutable,
        }}
        style={[styles.image, dims]}
        resizeMode={FastImage.resizeMode.cover}
        onLoadStart={() => setLoading(true)}
        onLoadEnd={() => setLoading(false)}
        onError={() => {
          setLoading(false);
          setFailed(true);
        }}
      />
      {loading && (
        <View style={[styles.loadingOverlay, dims]}>
          <ActivityIndicator size="small" color={color.color_text_base_inverse} />
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: rpx(8),
    overflow: 'hidden',
  },
  image: {
    borderRadius: rpx(8),
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.15)',
    borderRadius: rpx(8),
  },
  errorBox: {
    backgroundColor: '#f0f0f0',
    borderRadius: rpx(8),
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default memo(ImageMessage);
