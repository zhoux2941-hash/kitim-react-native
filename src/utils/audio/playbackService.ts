import TrackPlayer, { Event } from 'react-native-track-player';
import AudioPlayerManager from './AudioPlayerManager';

/**
 * track-player 播放服务（在 index.js 通过 registerPlaybackService 注册）。
 * 将系统/远程事件转发给 AudioPlayerManager：
 * - RemoteDuck：来电或其它 App 抢占音频 → 暂停并保存断点 / 抢占结束 → 续播
 * - PlaybackError：播放出错 → 触发自动重试
 * - PlaybackQueueEnded：播放结束 → 归零
 * - RemotePlay / RemotePause：系统媒体控件
 */
export default async function playbackService(): Promise<void> {
  TrackPlayer.addEventListener(Event.RemotePlay, () => AudioPlayerManager.onRemotePlay());
  TrackPlayer.addEventListener(Event.RemotePause, () => AudioPlayerManager.onRemotePause());
  TrackPlayer.addEventListener(Event.RemoteDuck, (data: any) => {
    AudioPlayerManager.onRemoteDuck(!!(data && data.paused), !!(data && data.permanent));
  });
  TrackPlayer.addEventListener(Event.PlaybackError, () => AudioPlayerManager.onPlaybackError());
  TrackPlayer.addEventListener(Event.PlaybackQueueEnded, () => AudioPlayerManager.onQueueEnded());
}
