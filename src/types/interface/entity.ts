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
  quote?: QuoteSnapshot; // 引用回复：原消息的自包含快照
}

export interface MessageRecord extends Message {
  is_owner: 0 | 1;
}

// 引用回复快照：随回复消息一同存储/传输，渲染时不依赖原消息是否仍在内存/数据库中
export interface QuoteSnapshot {
  hash: string; // 原消息 hash，仅用于可选的“点击跳转到原消息”
  content_type: ENUM_MESSAGE_CONTENT_TYPE;
  summary: string; // 预先计算并截断的展示文本（冻结）
  is_owner?: 0 | 1; // 原消息作者是否为自己（用于展示作者名）
}
