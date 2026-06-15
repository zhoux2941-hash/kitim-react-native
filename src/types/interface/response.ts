import { MessageRecord } from './entity';
import { ENUM_MESSAGE_DIST_TYPE, ENUM_MESSAGE_RESPONSE_STATUS, ENUM_SOCKET_MESSAGE_TYPE } from '../enum/message';

// 发送给其他人消息
export interface CHAT_MESSAGE {
  type: ENUM_MESSAGE_DIST_TYPE; // 私聊还是群聊
  sender_id: number; // 发送者ID
  receive_id: number; // 接收者ID
  messages: MessageRecord[];
}

export interface RESPONSE_MESSAGE {
  status: ENUM_MESSAGE_RESPONSE_STATUS;
  data: any;
}

// 消息已读状态同步（跨设备）
export interface READ_STATUS_MESSAGE {
  user_id: number; // 已读操作的用户ID
  dist_id: number; // 对话方ID
  dist_type: ENUM_MESSAGE_DIST_TYPE;
  message_ids: number[]; // 被标记为已读的消息ID列表
  read_time: number; // 已读时间戳
}

// SOCKET统一返回内容
export interface SOCKET_RESPONSE {
  message_type: ENUM_SOCKET_MESSAGE_TYPE;
  message: CHAT_MESSAGE | RESPONSE_MESSAGE | READ_STATUS_MESSAGE;
}
