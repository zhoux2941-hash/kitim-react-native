import { AppState, AppStateStatus } from 'react-native';
import TrackPlayer, { Capability } from 'react-native-track-player';
import InCallManager from 'react-native-incall-manager';
import config from '@/config';
import { MessageRecord } from '@/types/interface/entity';

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';
export type AudioRoute = 'earpiece' | 'speaker';

export interface PlaybackSnapshot {
  hash: string | null;
  status: PlaybackStatus;
  position: number; // 秒
  duration: number; // 秒
  route: AudioRoute;
  error: boolean;
}

type Listener = (snapshot: PlaybackSnapshot) => void;

const MAX_RETRY = 3;
const RETRY_BASE_DELAY = 400; // ms
const PROGRESS_INTERVAL = 250; // ms

/** 把消息里的 content 解析为可播放的音频地址（兼容绝对 URL 与相对路径） */
function resolveAudioUrl(content: string): string {
  if (/^https?:\/\//i.test(content)) {
    return content;
  }
  const host = String(config.baseUrl || '').replace(/\/api\/?$/, '');
  const path = content.startsWith('/') ? content : `/${content}`;
  return `${host}${path}`;
}

/** incall-manager 为原生模块，未链接或调用异常时降级（仅失去路由控制，不影响播放） */
function safeInCall(fn: () => void): void {
  try {
    fn();
  } catch (e) {
    // ignore
  }
}

/**
 * 语音播放控制器（单例）。
 * 同一时刻只播放一条语音；封装 track-player 播放、incall-manager 路由、
 * 来电/后台中断后的断点续播，以及失败自动重试 3 次。各气泡通过订阅获取状态。
 */
class AudioPlayerManager {
  private static instance: AudioPlayerManager;

  private setupDone = false;
  private listeners = new Set<Listener>();

  private hash: string | null = null;
  private url = '';
  private status: PlaybackStatus = 'idle';
  private position = 0;
  private duration = 0;
  private route: AudioRoute = 'speaker';

  private retryCount = 0;
  private retrying = false;
  private ended = false;

  private savedPosition = 0;
  private wasInterrupted = false; // 被来电/其它音频抢占
  private wasBackgrounded = false; // 被切到后台
  private inCallActive = false;

  private poller: ReturnType<typeof setInterval> | null = null;
  private polling = false;

  public static getInstance(): AudioPlayerManager {
    if (!this.instance) {
      this.instance = new AudioPlayerManager();
    }
    return this.instance;
  }

  // ---------- 订阅 ----------
  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): PlaybackSnapshot {
    return {
      hash: this.hash,
      status: this.status,
      position: this.position,
      duration: this.duration,
      route: this.route,
      error: this.status === 'error',
    };
  }

  private emit(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  // ---------- 初始化 ----------
  public async setup(): Promise<void> {
    if (this.setupDone) {
      return;
    }
    this.setupDone = true;
    try {
      await TrackPlayer.setupPlayer();
    } catch (e) {
      // setupPlayer 在已初始化时会抛错，忽略
    }
    try {
      await TrackPlayer.updateOptions({
        capabilities: [Capability.Play, Capability.Pause],
        compactCapabilities: [Capability.Play, Capability.Pause],
      });
    } catch (e) {
      // ignore
    }
    AppState.addEventListener('change', this.handleAppStateChange);
  }

  // ---------- 对外播放控制 ----------
  public async play(message: MessageRecord): Promise<void> {
    await this.setup();
    const url = resolveAudioUrl(message.content);

    if (this.hash === message.hash) {
      if (this.status === 'playing') {
        return;
      }
      if (this.status === 'paused' && !this.ended) {
        this.resume();
        return;
      }
      // 已播完 / 出错 → 重新加载（出错时从失败位置继续）
      const from = this.status === 'error' ? this.position : 0;
      this.retryCount = 0;
      this.retrying = false;
      this.ended = false;
      this.loadAndPlay(url, from, message.hash);
      return;
    }

    // 切换到另一条语音
    this.retryCount = 0;
    this.retrying = false;
    this.ended = false;
    this.savedPosition = 0;
    this.loadAndPlay(url, 0, message.hash);
  }

  public pause(): void {
    if (this.status !== 'playing') {
      return;
    }
    this.savedPosition = this.position;
    this.stopPoller();
    TrackPlayer.pause().catch(() => {});
    this.status = 'paused';
    this.emit();
  }

  public seek(seconds: number): void {
    if (!this.hash) {
      return;
    }
    const target = this.duration ? Math.max(0, Math.min(seconds, this.duration)) : Math.max(0, seconds);
    this.position = target;
    this.savedPosition = target;
    this.emit();
    TrackPlayer.seekTo(target).catch(() => {});
  }

  public toggleRoute(): void {
    this.route = this.route === 'speaker' ? 'earpiece' : 'speaker';
    safeInCall(() => InCallManager.setForceSpeakerphoneOn(this.route === 'speaker'));
    this.emit();
  }

  /** 错误态下手动重试 */
  public retry(message: MessageRecord): void {
    this.retryCount = 0;
    this.retrying = false;
    this.ended = false;
    const url = resolveAudioUrl(message.content);
    const from = this.hash === message.hash ? this.position : 0;
    this.loadAndPlay(url, from, message.hash);
  }

  /** 离开聊天页时停止并释放 */
  public stop(): void {
    this.stopPoller();
    TrackPlayer.reset().catch(() => {});
    this.stopRoute();
    this.hash = null;
    this.url = '';
    this.status = 'idle';
    this.position = 0;
    this.duration = 0;
    this.retryCount = 0;
    this.retrying = false;
    this.ended = false;
    this.savedPosition = 0;
    this.wasInterrupted = false;
    this.wasBackgrounded = false;
    this.emit();
  }

  // ---------- 供 playbackService 调用的事件入口 ----------
  public onRemoteDuck(paused: boolean, permanent: boolean): void {
    if (paused) {
      // 来电/其它音频抢占
      if (this.status === 'playing') {
        this.savedPosition = this.position;
        this.wasInterrupted = !permanent;
        this.stopPoller();
        TrackPlayer.pause().catch(() => {});
        this.status = 'paused';
        this.emit();
      }
    } else if (this.wasInterrupted) {
      // 抢占结束 → 断点续播
      this.wasInterrupted = false;
      this.resumeFrom(this.savedPosition);
    }
  }

  public onPlaybackError(): void {
    if (this.status === 'playing' || this.status === 'loading') {
      this.scheduleRetry();
    }
  }

  public onQueueEnded(): void {
    this.stopPoller();
    this.ended = true;
    this.position = 0;
    this.savedPosition = 0;
    this.status = 'paused';
    this.stopRoute();
    this.emit();
  }

  public onRemotePlay(): void {
    if (this.hash) {
      this.resume();
    }
  }

  public onRemotePause(): void {
    this.pause();
  }

  // ---------- 内部实现 ----------
  private handleAppStateChange = (state: AppStateStatus): void => {
    if (state === 'background' || state === 'inactive') {
      if (this.status === 'playing') {
        this.savedPosition = this.position;
        this.wasBackgrounded = true;
        this.stopPoller();
        TrackPlayer.pause().catch(() => {});
        this.status = 'paused';
        this.emit();
      }
    } else if (state === 'active' && this.wasBackgrounded) {
      this.wasBackgrounded = false;
      this.resumeFrom(this.savedPosition);
    }
  };

  private async loadAndPlay(url: string, fromPosition: number, hash: string): Promise<void> {
    if (this.hash !== hash) {
      this.duration = 0;
    }
    this.hash = hash;
    this.url = url;
    this.status = 'loading';
    this.position = fromPosition;
    this.emit();

    try {
      await TrackPlayer.reset();
      await TrackPlayer.add({ url, title: 'voice' });
      this.startRoute();
      if (fromPosition > 0) {
        await TrackPlayer.seekTo(fromPosition);
      }
      await TrackPlayer.play();
      this.status = 'playing';
      this.emit();
      this.startPoller();
    } catch (e) {
      this.scheduleRetry();
    }
  }

  private resume(): void {
    this.startRoute();
    this.status = 'playing';
    this.emit();
    TrackPlayer.play()
      .then(() => this.startPoller())
      .catch(() => this.scheduleRetry());
  }

  private resumeFrom(position: number): void {
    if (!this.hash) {
      return;
    }
    this.startRoute();
    this.status = 'playing';
    this.emit();
    (async () => {
      try {
        if (position > 0) {
          await TrackPlayer.seekTo(position);
        }
        await TrackPlayer.play();
        this.startPoller();
      } catch (e) {
        this.scheduleRetry();
      }
    })();
  }

  private scheduleRetry(): void {
    if (this.retrying) {
      return;
    }
    this.stopPoller();
    if (this.retryCount < MAX_RETRY) {
      this.retrying = true;
      this.retryCount += 1;
      this.status = 'loading';
      this.emit();
      setTimeout(() => {
        this.retrying = false;
        if (this.hash) {
          this.loadAndPlay(this.url, this.position, this.hash);
        }
      }, RETRY_BASE_DELAY * this.retryCount);
    } else {
      this.status = 'error';
      this.emit();
    }
  }

  private startRoute(): void {
    if (!this.inCallActive) {
      safeInCall(() => InCallManager.start({ media: 'audio', auto: true }));
      this.inCallActive = true;
    }
    safeInCall(() => InCallManager.setForceSpeakerphoneOn(this.route === 'speaker'));
  }

  private stopRoute(): void {
    if (this.inCallActive) {
      safeInCall(() => InCallManager.stop());
      this.inCallActive = false;
    }
  }

  private startPoller(): void {
    this.stopPoller();
    this.poller = setInterval(() => {
      this.tickProgress();
    }, PROGRESS_INTERVAL);
  }

  private stopPoller(): void {
    if (this.poller) {
      clearInterval(this.poller);
      this.poller = null;
    }
  }

  private async tickProgress(): Promise<void> {
    if (this.polling) {
      return;
    }
    this.polling = true;
    try {
      const progress = await TrackPlayer.getProgress();
      if (progress) {
        this.position = progress.position || 0;
        if (progress.duration) {
          this.duration = progress.duration;
        }
        this.emit();
      }
    } catch (e) {
      // ignore
    } finally {
      this.polling = false;
    }
  }
}

export default AudioPlayerManager.getInstance();
