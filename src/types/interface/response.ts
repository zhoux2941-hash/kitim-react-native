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

// 收到对方撤回消息的通知
export interface RECALL_MESSAGE {
  hash: string; // 被撤回消息的 hash
  sender_id: number; // 撤回发起者
  receive_id: number; // 接收者
}

// SOCKET统一返回内容
export interface SOCKET_RESPONSE {
  message_type: ENUM_SOCKET_MESSAGE_TYPE;
  message: CHAT_MESSAGE | RESPONSE_MESSAGE | RECALL_MESSAGE;
}
