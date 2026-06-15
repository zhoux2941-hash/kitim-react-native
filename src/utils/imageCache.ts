/**
 * 图片三级缓存管理器
 * L1: 内存 LRU 缓存
 * L2: FastImage 磁盘缓存 (原生层)
 * L3: 网络请求
 */

// LRU 内存缓存
class LRUMemoryCache {
  private cache = new Map<string, { data: string; size: number }>();
  private currentSize = 0;
  private maxSize: number;

  constructor(maxSizeMB: number = 50) {
    this.maxSize = maxSizeMB * 1024 * 1024;
  }

  get(key: string): string | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.data;
  }

  put(key: string, data: string, sizeBytes: number): void {
    if (sizeBytes > this.maxSize * 0.4) return;

    const existing = this.cache.get(key);
    if (existing) {
      this.currentSize -= existing.size;
      this.cache.delete(key);
    }

    while (this.currentSize + sizeBytes > this.maxSize && this.cache.size > 0) {
      const oldestKey = this.cache.keys().next().value;
      const evicted = this.cache.get(oldestKey);
      if (evicted) {
        this.currentSize -= evicted.size;
        this.cache.delete(oldestKey);
      }
    }

    this.cache.set(key, { data, size: sizeBytes });
    this.currentSize += sizeBytes;
  }

  clear(): void {
    this.cache.clear();
    this.currentSize = 0;
  }
}

// 网络下载到内存
async function fetchToMemory(uri: string): Promise<string | null> {
  try {
    const response = await fetch(uri);
    if (!response.ok) return null;
    const blob = await response.blob();
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// 缓存管理器
class ImageCacheManager {
  private memoryCache = new LRUMemoryCache(50);

  async getImageData(uri: string): Promise<string> {
    const cached = this.memoryCache.get(uri);
    if (cached) return cached;

    const data = await fetchToMemory(uri);
    if (data) {
      this.memoryCache.put(uri, data, data.length);
      return data;
    }

    return uri;
  }

  async warmAdjacent(uris: string[], currentIndex: number): Promise<void> {
    const adjacent = [uris[currentIndex - 1], uris[currentIndex + 1]].filter(Boolean);

    await Promise.all(
      adjacent.map(async (uri) => {
        if (uri && !this.memoryCache.get(uri)) {
          const data = await fetchToMemory(uri);
          if (data) this.memoryCache.put(uri, data, data.length);
        }
      })
    );
  }

  releaseMemory(): void {
    this.memoryCache.clear();
  }
}

export const imageCacheManager = new ImageCacheManager();
