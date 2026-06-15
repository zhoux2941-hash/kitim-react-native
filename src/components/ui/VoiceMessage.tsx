import React, { useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  LayoutChangeEvent,
  GestureResponderEvent,
} from 'react-native';
import FeatherIcon from 'react-native-vector-icons/Feather';
import color from '@/components/library/style';
import { rpx } from '@/utils/screen';
import { formatDuration } from '@/utils';
import { MessageRecord } from '@/types/interface/entity';
import useAudioPlayback from '@/hooks/useAudioPlayback';
import { barsFromSeed } from '@/utils/audio/waveform';

interface Props {
  message: MessageRecord;
  isOwner: boolean;
}

const BAR_COUNT = 28;
const BAR_MAX_HEIGHT = rpx(22);
const BAR_MIN_HEIGHT = rpx(4);

const VoiceMessage: React.FC<Props> = ({ message, isOwner }) => {
  const { isActive, status, position, duration, route, togglePlay, toggleRoute, seek } = useAudioPlayback(message);

  // 波形形状由 hash 决定，渲染期间保持稳定
  const bars = useRef<number[]>(barsFromSeed(message.hash, BAR_COUNT)).current;
  const waveWidth = useRef(0);

  const progress = duration > 0 ? Math.min(1, position / duration) : 0;
  const filled = Math.round(progress * BAR_COUNT);

  const activeBar = isOwner ? '#ffffff' : color.color_link;
  const inactiveBar = isOwner ? 'rgba(255,255,255,0.45)' : color.color_icon_base;
  const textColor = isOwner ? 'rgba(255,255,255,0.9)' : color.color_text_caption;
  const iconColor = isOwner ? '#ffffff' : color.color_link;

  const onWaveLayout = (e: LayoutChangeEvent) => {
    waveWidth.current = e.nativeEvent.layout.width;
  };

  const onWaveSeek = (e: GestureResponderEvent) => {
    if (!isActive || duration <= 0 || waveWidth.current <= 0) {
      return;
    }
    const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / waveWidth.current));
    seek(ratio * duration);
  };

  const renderIcon = () => {
    if (isActive && status === 'loading') {
      return <ActivityIndicator size="small" color={iconColor} />;
    }
    if (isActive && status === 'error') {
      return <FeatherIcon name="rotate-ccw" size={rpx(20)} color={isOwner ? '#ffffff' : color.brand_error} />;
    }
    const playing = isActive && status === 'playing';
    return <FeatherIcon name={playing ? 'pause' : 'play'} size={rpx(20)} color={iconColor} />;
  };

  let infoText: string;
  if (isActive && status === 'error') {
    infoText = '播放失败，点击重试';
  } else if (isActive && (status === 'playing' || status === 'paused')) {
    infoText = `${formatDuration(position)} / ${formatDuration(duration)}`;
  } else {
    infoText = formatDuration(duration);
  }

  const showRouteToggle = isActive && (status === 'playing' || status === 'paused');

  return (
    <View style={styles.row}>
      <TouchableOpacity onPress={togglePlay} style={styles.playBtn} activeOpacity={0.7}>
        {renderIcon()}
      </TouchableOpacity>

      <View style={styles.center}>
        <View
          style={styles.wave}
          onLayout={onWaveLayout}
          onStartShouldSetResponder={() => true}
          onResponderRelease={onWaveSeek}
        >
          {bars.map((h, i) => (
            <View
              key={i}
              style={[
                styles.bar,
                {
                  height: Math.max(BAR_MIN_HEIGHT, h * BAR_MAX_HEIGHT),
                  backgroundColor: i < filled ? activeBar : inactiveBar,
                },
              ]}
            />
          ))}
        </View>
        <View style={styles.meta}>
          <Text style={[styles.info, { color: textColor }]}>{infoText}</Text>
          {showRouteToggle && (
            <TouchableOpacity onPress={toggleRoute} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <FeatherIcon name={route === 'speaker' ? 'volume-2' : 'volume-1'} size={rpx(15)} color={textColor} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: rpx(160),
    maxWidth: rpx(230),
  },
  playBtn: {
    width: rpx(30),
    height: rpx(30),
    borderRadius: rpx(15),
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: rpx(8),
  },
  center: {
    flex: 1,
  },
  wave: {
    flexDirection: 'row',
    alignItems: 'center',
    height: BAR_MAX_HEIGHT,
  },
  bar: {
    width: rpx(2),
    marginHorizontal: rpx(1),
    borderRadius: rpx(1),
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: rpx(4),
  },
  info: {
    fontSize: rpx(11),
  },
});

export default VoiceMessage;
