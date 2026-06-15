import { ENUM_MESSAGE_CONTENT_TYPE } from '@/types/enum/message';
import { MessageRecord } from '@/types/interface/entity';
import { Friend, User } from '@/types/interface/user';

/**
 * 转发信封：当一条消息的 content_type 为 FORWARD 时，其 content 字段是本结构的 JSON 串。
 * 这是 recent 预览 / 本地持久化 / 接收端展示三处共享的同一份结构。
 */
export interface ForwardEnvelope {
  content_type: ENUM_MESSAGE_CONTENT_TYPE; // 原始内容类型，绝不降级为纯文本
  content: string; // 原始内容（文本 / 图片地址 / ...）
  from: { user_id: number; nickname: string }; // 真正的原始来源
}

export interface DisplayContent {
  isForward: boolean;
  from?: { user_id: number; nickname: string };
  contentType: ENUM_MESSAGE_CONTENT_TYPE; // 生效的内容类型（转发时为内层类型）
  body: string; // 气泡正文（不含 [转发] 前缀）
  preview: string; // 单行预览（含 [转发]/类型标签），用于最近会话列表
}

const TYPE_LABEL: Partial<Record<ENUM_MESSAGE_CONTENT_TYPE, string>> = {
  [ENUM_MESSAGE_CONTENT_TYPE.IMAGE]: '[图片]',
  [ENUM_MESSAGE_CONTENT_TYPE.AUDIO]: '[语音]',
  [ENUM_MESSAGE_CONTENT_TYPE.VIDEO]: '[视频]',
};

/** 按内容类型生成可读文案：文本原样，媒体给标签。 */
function labelFor(contentType: ENUM_MESSAGE_CONTENT_TYPE, content: string): string {
  return TYPE_LABEL[contentType] ?? content;
}

/**
 * 解析转发信封。防御非法/异端 payload：解析失败或结构不符返回 null，绝不抛错。
 */
export function parseForwardEnvelope(content: string): ForwardEnvelope | null {
  try {
    const data = JSON.parse(content);
    if (
      data &&
      typeof data === 'object' &&
      typeof data.content_type === 'string' &&
      typeof data.content === 'string' &&
      data.from &&
      typeof data.from.user_id === 'number'
    ) {
      return data as ForwardEnvelope;
    }
  } catch (e) {
    // 非法 JSON，按 null 处理
  }
  return null;
}

/**
 * 由一条消息构造转发信封。
 * 若该消息本身就是转发（content_type=FORWARD），复用其内层信封——折叠嵌套，
 * 使 from / content_type / content 始终指向最初的原始来源。
 */
export function buildForwardEnvelope(
  message: MessageRecord,
  ctx: { currentUser: User; friend: Friend },
): ForwardEnvelope {
  if (message.content_type === ENUM_MESSAGE_CONTENT_TYPE.FORWARD) {
    const inner = parseForwardEnvelope(message.content);
    if (inner) {
      return inner;
    }
  }

  const { currentUser, friend } = ctx;
  const from = message.is_owner
    ? { user_id: currentUser.id, nickname: currentUser.nickname }
    : { user_id: friend.fid, nickname: friend.remark || friend.nickname };

  return {
    content_type: message.content_type,
    content: message.content,
    from,
  };
}

/**
 * 统一展示解析：recent 预览与 chat 气泡都用它读同一份结构。
 */
export function getDisplayContent(message: MessageRecord): DisplayContent {
  if (message.content_type === ENUM_MESSAGE_CONTENT_TYPE.FORWARD) {
    const env = parseForwardEnvelope(message.content);
    if (env) {
      const body = labelFor(env.content_type, env.content);
      return {
        isForward: true,
        from: env.from,
        contentType: env.content_type,
        body,
        preview: `[转发] ${body}`,
      };
    }
    // 信封损坏：回退展示原始 content，不崩溃
    return {
      isForward: true,
      contentType: ENUM_MESSAGE_CONTENT_TYPE.TEXT,
      body: message.content,
      preview: message.content,
    };
  }

  const body = labelFor(message.content_type, message.content);
  return {
    isForward: false,
    contentType: message.content_type,
    body,
    preview: body,
  };
}
