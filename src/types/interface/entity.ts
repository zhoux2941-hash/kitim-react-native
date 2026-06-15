import { ENUM_MESSAGE_CONTENT_TYPE, ENUM_MESSAGE_DIST_TYPE } from '../enum/message';

// 与后端一致
export interface Message {
  id?: number;
  hash: string;
  user_id: number;
  dist_id: number;
  dist_type: ENUM_MESSAGE_DIST_TYPE;
  content_type: ENUM_MESSAGE_CONTENT_TYPE;
  content: string;
  create_time: number;
  is_received?: number;
  is_sent?: number;
  status?: number;
  // 引用回复字段（全部 optional，向后兼容）
  quote_hash?: string; // 被引用消息的 hash
  quote_content?: string; // 被引用消息内容快照（降级兜底）
  quote_user_id?: number; // 被引用消息发送者 ID
}

export interface MessageRecord extends Message {
  is_owner: 0 | 1;
}
