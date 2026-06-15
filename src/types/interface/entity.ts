import { ENUM_MESSAGE_CONTENT_TYPE, ENUM_MESSAGE_DIST_TYPE, ENUM_MESSAGE_STATUS } from '../enum/message';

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
  status: ENUM_MESSAGE_STATUS; // 单条消息的唯一真相，取代 is_received/is_sent/旧 status
}

export interface MessageRecord extends Message {
  is_owner: 0 | 1;
}
