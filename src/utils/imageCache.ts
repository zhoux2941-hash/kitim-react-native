import { Image } from 'react-native';
import RNFS from 'react-native-fs';
import AsyncStorage from '@react-native-async-storage/async-storage';
import md5 from 'md5';
import { resolveImageUrl } from '@/utils';

/**
 * 图片三级缓存：内存(LRU) -> 磁盘(react-native-fs) -> 网络。
 *
 * - 内存层：Map 保存 key -> file:// 路径，按 LRU 淘汰，仅释放 JS 引用（文件仍在磁盘）。
 * - 磁盘层：文件落在 CachesDirectory/image_cache 下，以 md5(url) 命名；索引(大小/最近访问)持久化到
 *   AsyncStorage，超出磁盘预算时按最近最少使用删除文件。
 * - 网络层：未命中时通过 RNFS.downloadFile 下载到磁盘。
 *
 * 同一 url 的并发请求通过 inflight 去重，避免重复下载。
 */

export interface ImageSize {
  width: number;
  height: number;
}

interface DiskEntry {
  path: string; // 不含 scheme 的磁盘路径，供 RNFS 使用
  size: number;
  lastAccess: number;
}

const INDEX_KEY = '@CACHE/IMAGE_INDEX';
const CACHE_DIR = `${RNFS.CachesDirectoryPath}/image_cache`;
const MEM_CAP = 60; // 内存中最多保留的图片路径数量
const MAX_DISK_BYTES = 100 * 1024 * 1024; // 磁盘缓存上限 100MB
const PERSIST_DELAY = 500;

const withScheme = (path: string) => (path.startsWith('file://') ? path : `file://${path}`);

class ImageCache {
  private memLRU = new Map<string, string>(); // key -> file:// 路径
  private dims = new Map<string, ImageSize>(); // key -> 尺寸
  private inflight = new Map<string, Promise<string>>(); // key -> 下载中的 promise
  private index = new Map<string, DiskEntry>(); // key -> 磁盘条目
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  private keyOf(resolvedUrl: string) {
    return md5(resolvedUrl);
  }

  private diskPath(key: string) {
    return `${CACHE_DIR}/${key}`;
  }

  private ensureInit() {
    if (this.initialized) {
      return Promise.resolve();
    }
    if (!this.initPromise) {
      this.initPromise = this.init();
    }
    return this.initPromise;
  }

  private async init() {
    try {
      if (!(await RNFS.exists(CACHE_DIR))) {
        await RNFS.mkdir(CACHE_DIR);
      }
      const raw = await AsyncStorage.getItem(INDEX_KEY);
      if (raw) {
        const arr: [string, DiskEntry][] = JSON.parse(raw);
        this.index = new Map(arr);
      }
    } catch (e) {
      // 初始化失败时以空索引继续，后续请求会按需重新下载
      this.index = new Map();
    } finally {
      this.initialized = true;
    }
  }

  /** 把 key 提升到内存 LRU 末尾，超出容量时淘汰最旧的（不删磁盘文件） */
  private touchMem(key: string, uri: string) {
    if (this.memLRU.has(key)) {
      this.memLRU.delete(key);
    }
    this.memLRU.set(key, uri);
    while (this.memLRU.size > MEM_CAP) {
      const oldest = this.memLRU.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.memLRU.delete(oldest);
    }
  }

  private schedulePersist() {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
    }
    this.persistTimer = setTimeout(() => {
      const arr = Array.from(this.index.entries());
      AsyncStorage.setItem(INDEX_KEY, JSON.stringify(arr)).catch(() => undefined);
    }, PERSIST_DELAY);
  }

  /** 超过磁盘预算时，按最近最少使用删除文件 */
  private async evictIfNeeded() {
    let total = 0;
    this.index.forEach((e) => (total += e.size));
    if (total <= MAX_DISK_BYTES) {
      return;
    }
    const entries = Array.from(this.index.entries()).sort((a, b) => a[1].lastAccess - b[1].lastAccess);
    for (const [key, entry] of entries) {
      if (total <= MAX_DISK_BYTES) {
        break;
      }
      try {
        if (await RNFS.exists(entry.path)) {
          await RNFS.unlink(entry.path);
        }
      } catch (e) {
        // 删除失败忽略，仍从索引中移除以免反复尝试
      }
      total -= entry.size;
      this.index.delete(key);
      this.memLRU.delete(key);
    }
  }

  /**
   * 获取图片本地 file:// 路径：内存 -> 磁盘 -> 网络下载。
   * 失败时抛出错误（调用方可回退到远程地址）。
   */
  public async getLocalPath(url: string): Promise<string> {
    await this.ensureInit();
    const resolved = resolveImageUrl(url);
    const key = this.keyOf(resolved);

    const cached = this.memLRU.get(key);
    if (cached) {
      this.touchMem(key, cached);
      return cached;
    }

    const pending = this.inflight.get(key);
    if (pending) {
      return pending;
    }

    const promise = (async () => {
      const now = Date.now();
      const entry = this.index.get(key);
      // 磁盘命中
      if (entry && (await RNFS.exists(entry.path))) {
        entry.lastAccess = now;
        const uri = withScheme(entry.path);
        this.touchMem(key, uri);
        this.schedulePersist();
        return uri;
      }
      // 网络下载
      const path = this.diskPath(key);
      try {
        const res = await RNFS.downloadFile({ fromUrl: resolved, toFile: path }).promise;
        if (res.statusCode && res.statusCode >= 400) {
          throw new Error(`download failed: ${res.statusCode}`);
        }
        const stat = await RNFS.stat(path);
        const size = Number(stat.size) || 0;
        this.index.set(key, { path, size, lastAccess: now });
        const uri = withScheme(path);
        this.touchMem(key, uri);
        await this.evictIfNeeded();
        this.schedulePersist();
        return uri;
      } catch (e) {
        try {
          if (await RNFS.exists(path)) {
            await RNFS.unlink(path);
          }
        } catch (cleanupErr) {
          // ignore
        }
        throw e;
      }
    })();

    this.inflight.set(key, promise);
    try {
      return await promise;
    } finally {
      this.inflight.delete(key);
    }
  }

  /** 仅查内存层（同步），用于首帧立即渲染已缓存图片。未命中返回 undefined。 */
  public getCachedSync(url: string): string | undefined {
    const key = this.keyOf(resolveImageUrl(url));
    const uri = this.memLRU.get(key);
    if (uri) {
      this.touchMem(key, uri);
    }
    return uri;
  }

  /** 预热相邻图片，提升左右滑动切换速度（忽略错误）。 */
  public prefetch(urls: string[]) {
    urls.forEach((url) => {
      if (url) {
        this.getLocalPath(url).catch(() => undefined);
      }
    });
  }

  /** 获取图片真实尺寸，结果会被缓存，用于按宽高比布局缩略图与全屏图。 */
  public async getSize(url: string): Promise<ImageSize> {
    const key = this.keyOf(resolveImageUrl(url));
    const cached = this.dims.get(key);
    if (cached) {
      return cached;
    }
    let uri: string;
    try {
      uri = await this.getLocalPath(url);
    } catch (e) {
      uri = resolveImageUrl(url);
    }
    return new Promise<ImageSize>((resolve) => {
      Image.getSize(
        uri,
        (width, height) => {
          const size = { width, height };
          this.dims.set(key, size);
          resolve(size);
        },
        () => resolve({ width: 0, height: 0 }),
      );
    });
  }

  /** 清空所有缓存（内存 + 磁盘 + 索引）。 */
  public async clear() {
    try {
      if (await RNFS.exists(CACHE_DIR)) {
        await RNFS.unlink(CACHE_DIR);
      }
      await RNFS.mkdir(CACHE_DIR);
    } catch (e) {
      // ignore
    }
    this.memLRU.clear();
    this.dims.clear();
    this.index.clear();
    await AsyncStorage.removeItem(INDEX_KEY).catch(() => undefined);
  }
}

export default new ImageCache();
