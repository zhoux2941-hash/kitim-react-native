import { MessageRecord } from './entity';
import { ENUM_MESSAGE_DIST_TYPE, ENUM_MESSAGE_RESPONSE_STATUS, ENUM_SOCKET_MESSAGE_TYPE } from '../enum/message';

// 发送给其他人消息
export interface CHAT_MESSAGE {
  type: ENUM_MESSAGE_DIST_TYPE; // 私聊还是群聊
  sender_id: number; // 发送者ID
  receive_id: number; // 接收者ID
  messages: MessageRecord[];
}

// MESSAGE_STATUS_CONFIRM / MESSAGE_STATUS_UPDATE 的 data 载荷
export interface MESSAGE_STATUS_PAYLOAD {
  hashes: string[]; // 受影响的消息 hash
  reader_id: number; // 阅读者/接收者 ID
  is_received?: 0 | 1;
  is_read?: 0 | 1;
}

export interface RESPONSE_MESSAGE {
  status: ENUM_MESSAGE_RESPONSE_STATUS;
  data: MESSAGE_STATUS_PAYLOAD;
}

// SOCKET统一返回内容
export interface SOCKET_RESPONSE {
  message_type: ENUM_SOCKET_MESSAGE_TYPE;
  message: CHAT_MESSAGE | RESPONSE_MESSAGE;
}
