import { useEffect, useState } from 'react';
import ImageCache, { ImageSize } from '@/utils/imageCache';
import { resolveImageUrl } from '@/utils';

interface Result {
  source: { uri: string };
  loading: boolean;
  error: boolean;
  size: ImageSize | null;
}

/**
 * 通过三级缓存解析图片本地路径。
 * - 内存命中：首帧直接返回本地路径。
 * - 未命中：先用远程地址占位，磁盘/网络解析完成后切换为本地 file:// 路径。
 * url 变化或组件卸载时会取消过期的异步回写，避免竞态。
 */
export default function useCachedImage(url: string): Result {
  const initial = url ? ImageCache.getCachedSync(url) : undefined;
  const [uri, setUri] = useState<string>(initial || (url ? resolveImageUrl(url) : ''));
  const [loading, setLoading] = useState<boolean>(!!url && !initial);
  const [error, setError] = useState<boolean>(false);
  const [size, setSize] = useState<ImageSize | null>(null);

  useEffect(() => {
    if (!url) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    const sync = ImageCache.getCachedSync(url);
    if (sync) {
      setUri(sync);
      setLoading(false);
      setError(false);
    } else {
      setUri(resolveImageUrl(url));
      setLoading(true);
      setError(false);
      ImageCache.getLocalPath(url)
        .then((local) => {
          if (!cancelled) {
            setUri(local);
            setLoading(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setError(true);
            setLoading(false);
          }
        });
    }

    ImageCache.getSize(url)
      .then((s) => {
        if (!cancelled) {
          setSize(s);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [url]);

  return { source: { uri }, loading, error, size };
}
