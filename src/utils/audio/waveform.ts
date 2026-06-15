/**
 * 生成「装饰性」波形柱高。
 * 基于消息 hash 的确定性伪随机，保证同一条语音每次渲染的波形形状一致、不闪烁。
 * 返回值为归一化柱高数组，范围约 [0.2, 1]。
 */
export function barsFromSeed(seed: string, count = 28): number[] {
  // 基于字符串生成一个 32 位种子（xmur3 思路）
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }

  // mulberry32 伪随机
  const rand = (): number => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };

  return Array.from({ length: count }, () => 0.2 + rand() * 0.8);
}
