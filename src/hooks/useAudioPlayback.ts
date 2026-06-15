import { useEffect, useState } from 'react';
import AudioPlayerManager, { AudioRoute, PlaybackSnapshot, PlaybackStatus } from '@/utils/audio/AudioPlayerManager';
import { MessageRecord } from '@/types/interface/entity';

export interface UseAudioPlayback {
  /** 当前播放器是否正在处理这条消息 */
  isActive: boolean;
  status: PlaybackStatus;
  position: number;
  duration: number;
  route: AudioRoute;
  /** 主按钮：播放/暂停/续播/出错重试 */
  togglePlay: () => void;
  /** 听筒 <-> 扬声器 */
  toggleRoute: () => void;
  /** 拖动/点按进度条定位（秒） */
  seek: (seconds: number) => void;
}

/**
 * 订阅 AudioPlayerManager，返回「这条消息」的播放状态与操作。
 * 由于同一时刻只播一条，非活跃消息恒为 idle。
 */
export function useAudioPlayback(message: MessageRecord): UseAudioPlayback {
  const [snapshot, setSnapshot] = useState<PlaybackSnapshot>(() => AudioPlayerManager.getSnapshot());

  useEffect(() => {
    setSnapshot(AudioPlayerManager.getSnapshot());
    return AudioPlayerManager.subscribe(setSnapshot);
  }, []);

  const isActive = snapshot.hash === message.hash;
  const status: PlaybackStatus = isActive ? snapshot.status : 'idle';
  const position = isActive ? snapshot.position : 0;
  const duration = isActive ? snapshot.duration : 0;

  const togglePlay = () => {
    if (isActive && status === 'loading') {
      return;
    }
    if (isActive && status === 'playing') {
      AudioPlayerManager.pause();
      return;
    }
    if (isActive && status === 'error') {
      AudioPlayerManager.retry(message);
      return;
    }
    AudioPlayerManager.play(message);
  };

  return {
    isActive,
    status,
    position,
    duration,
    route: snapshot.route,
    togglePlay,
    toggleRoute: () => AudioPlayerManager.toggleRoute(),
    seek: (seconds: number) => {
      if (isActive) {
        AudioPlayerManager.seek(seconds);
      }
    },
  };
}

export default useAudioPlayback;
