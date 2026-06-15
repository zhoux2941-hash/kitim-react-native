import { ENUM_MESSAGE_CONTENT_TYPE } from '@/types/enum/message';

/**
 * 转发消息载荷结构
 * 作为线上传输、本地持久化、UI 展示的唯一数据源
 */
export interface ForwardPayload {
  source_name: string;                              // 原始发送者昵称
  source_id: number;                                // 原始发送者 ID
  source_content_type: ENUM_MESSAGE_CONTENT_TYPE;   // 保留原始内容类型
  source_content: string;                           // 原始内容（原文照搬）
  forward_time: number;                             // 转发时间戳
}

/**
 * 安全解析转发载荷，解析失败返回 null
 */
export function parseForwardPayload(content: string): ForwardPayload | null {
  try {
    const parsed = JSON.parse(content);
    if (
      parsed &&
      typeof parsed.source_name === 'string' &&
      typeof parsed.source_id === 'number' &&
      typeof parsed.source_content_type === 'string' &&
      typeof parsed.source_content === 'string' &&
      typeof parsed.forward_time === 'number'
    ) {
      return parsed as ForwardPayload;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 生成转发消息在 recent 列表中的预览文本
 * 格式：[转发] 来源名: 内容摘要
 */
export function getForwardPreview(content: string): string {
  const payload = parseForwardPayload(content);
  if (!payload) {
    return content;
  }
  // 根据原始内容类型生成摘要
  let summary = payload.source_content;
  if (payload.source_content_type !== ENUM_MESSAGE_CONTENT_TYPE.TEXT) {
    // 非文本类型用类型名代替
    const typeLabels: Record<string, string> = {
      [ENUM_MESSAGE_CONTENT_TYPE.IMAGE]: '[图片]',
      [ENUM_MESSAGE_CONTENT_TYPE.AUDIO]: '[语音]',
      [ENUM_MESSAGE_CONTENT_TYPE.VIDEO]: '[视频]',
      [ENUM_MESSAGE_CONTENT_TYPE.FORWARD]: '[聊天记录]',
    };
    summary = typeLabels[payload.source_content_type] || '[消息]';
  }
  return `[转发] ${payload.source_name}: ${summary}`;
}
