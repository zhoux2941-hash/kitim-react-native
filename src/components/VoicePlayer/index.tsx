import React, { useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  PanResponder,
  ActivityIndicator,
  GestureResponderEvent,
} from 'react-native';
import Icon from 'react-native-vector-icons/AntDesign';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { rpx } from '@/utils/screen';
import { useAudioPlayer, AudioPlayerState } from '@/hooks/useAudioPlayer';
import styles from './styles';

/** 波形条数量 */
const WAVE_BAR_COUNT = 28;
/** 波形条最小高度 */
const WAVE_BAR_MIN_HEIGHT = rpx(4);
/** 波形条最大高度 */
const WAVE_BAR_MAX_HEIGHT = rpx(24);

interface VoicePlayerProps {
  /** 音频文件 URI */
  uri: string;
  /** 音频时长（秒），可选，用于显示 */
  duration?: number;
  /** 波形幅度数据 (0~1 数组)，可选 */
  waveformData?: number[];
  /** 是否为"我发送的"消息 */
  isMine?: boolean;
}

/**
 * 生成伪随机波形数据（基于 URI hash，保证同一条消息波形一致）
 */
function generateWaveformData(uri: string, count: number): number[] {
  let hash = 0;
  for (let i = 0; i < uri.length; i++) {
    hash = (hash * 31 + uri.charCodeAt(i)) | 0;
  }
  const data: number[] = [];
  for (let i = 0; i < count; i++) {
    // 简单伪随机
    hash = (hash * 1103515245 + 12345) & 0x7fffffff;
    const value = (hash % 1000) / 1000;
    // 中间高两边低的钟形分布
    const bellCurve = Math.sin((i / count) * Math.PI);
    const amplitude = 0.3 + 0.7 * bellCurve * value;
    data.push(Math.max(0.15, Math.min(1, amplitude)));
  }
  return data;
}

/**
 * 格式化秒数为 mm:ss
 */
function formatTime(seconds: number): string {
  if (!seconds || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const VoicePlayer: React.FC<VoicePlayerProps> = ({
  uri,
  duration,
  waveformData,
  isMine = false,
}) => {
  const { state, actions } = useAudioPlayer(uri, duration);
  const { isPlaying, progress, isLoading, isEarpiece, isError } = state;

  // 波形数据
  const waveform = useMemo(
    () => waveformData || generateWaveformData(uri, WAVE_BAR_COUNT),
    [uri, waveformData],
  );

  // 进度比例
  const progressRatio = state.duration > 0 ? progress / state.duration : 0;

  // ---- 进度条拖动 ----
  const progressBarRef = useRef<View>(null);
  const progressBarWidth = useRef(rpx(180));

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt: GestureResponderEvent) => {
          progressBarRef.current?.measure((_x, _y, width) => {
            if (width > 0) progressBarWidth.current = width;
            const offsetX = evt.nativeEvent.locationX;
            const ratio = Math.max(0, Math.min(1, offsetX / progressBarWidth.current));
            actions.seekTo(ratio * state.duration);
          });
        },
        onPanResponderMove: (evt: GestureResponderEvent) => {
          const offsetX = evt.nativeEvent.locationX;
          const ratio = Math.max(0, Math.min(1, offsetX / progressBarWidth.current));
          actions.seekTo(ratio * state.duration);
        },
      }),
    [actions, state.duration],
  );

  // ---- 播放/暂停按钮 ----
  const renderPlayButton = useCallback(() => {
    if (isLoading) {
      return (
        <View style={styles.playButton}>
          <ActivityIndicator size="small" color={isMine ? '#fff' : '#333'} />
        </View>
      );
    }
    return (
      <TouchableOpacity
        style={[styles.playButton, isMine && styles.playButtonMine]}
        onPress={actions.togglePlay}
        activeOpacity={0.7}
      >
        <Icon
          name={isPlaying ? 'pause' : 'caretright'}
          size={rpx(16)}
          color={isMine ? '#fff' : '#333'}
        />
      </TouchableOpacity>
    );
  }, [isLoading, isPlaying, isMine, actions]);

  // ---- 波形可视化 ----
  const renderWaveform = useCallback(() => {
    return (
      <View style={styles.waveformContainer}>
        {waveform.map((amplitude, index) => {
          const barIndex = index / WAVE_BAR_COUNT;
          const isActive = barIndex <= progressRatio;
          const height = WAVE_BAR_MIN_HEIGHT + amplitude * (WAVE_BAR_MAX_HEIGHT - WAVE_BAR_MIN_HEIGHT);
          return (
            <View
              key={index}
              style={[
                styles.waveBar,
                {
                  height,
                  backgroundColor: isActive
                    ? isMine
                      ? '#fff'
                      : '#333'
                    : isMine
                    ? 'rgba(255,255,255,0.35)'
                    : 'rgba(0,0,0,0.15)',
                },
              ]}
            />
          );
        })}
      </View>
    );
  }, [waveform, progressRatio, isMine]);

  // ---- 进度条 ----
  const renderProgressBar = useCallback(() => {
    return (
      <View
        ref={progressBarRef}
        style={styles.progressBarContainer}
        {...panResponder.panHandlers}
      >
        <View style={styles.progressBarTrack}>
          <View
            style={[
              styles.progressBarFill,
              {
                width: `${Math.min(100, progressRatio * 100)}%`,
                backgroundColor: isMine ? 'rgba(255,255,255,0.9)' : '#333',
              },
            ]}
          />
        </View>
        <View
          style={[
            styles.progressBarThumb,
            {
              left: `${Math.min(100, progressRatio * 100)}%`,
              backgroundColor: isMine ? '#fff' : '#333',
            },
          ]}
        />
      </View>
    );
  }, [progressRatio, isMine, panResponder]);

  // ---- 听筒/扬声器切换 ----
  const renderAudioOutputToggle = useCallback(() => {
    return (
      <TouchableOpacity
        style={styles.audioToggle}
        onPress={actions.toggleEarpiece}
        activeOpacity={0.7}
      >
        <MaterialIcons
          name={isEarpiece ? 'phone-in-talk' : 'volume-up'}
          size={rpx(16)}
          color={isMine ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.4)'}
        />
      </TouchableOpacity>
    );
  }, [isEarpiece, isMine, actions]);

  // ---- 时长文字 ----
  const renderDuration = useCallback(() => {
    return (
      <Text style={[styles.durationText, isMine && styles.durationTextMine]}>
        {formatTime(state.duration)}
      </Text>
    );
  }, [state.duration, isMine]);

  // ---- 错误提示 ----
  if (isError) {
    return (
      <View style={[styles.container, isMine && styles.containerMine]}>
        <TouchableOpacity
          style={[styles.playButton, isMine && styles.playButtonMine]}
          onPress={() => {
            actions.resetPlayer();
            actions.togglePlay();
          }}
          activeOpacity={0.7}
        >
          <Icon name="reload" size={rpx(16)} color={isMine ? '#fff' : '#f4333c'} />
        </TouchableOpacity>
        <Text style={[styles.errorText, isMine && styles.errorTextMine]}>
          播放失败，点击重试
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, isMine && styles.containerMine]}>
      {/* 播放/暂停按钮 */}
      {renderPlayButton()}

      {/* 波形可视化 */}
      {renderWaveform()}

      {/* 进度条 */}
      {renderProgressBar()}

      {/* 时长 */}
      {renderDuration()}

      {/* 听筒/扬声器切换 */}
      {renderAudioOutputToggle()}
    </View>
  );
};

export default React.memo(VoicePlayer);
