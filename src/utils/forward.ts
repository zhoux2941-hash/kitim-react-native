import md5 from 'md5';
import { ENUM_MESSAGE_CONTENT_TYPE, ENUM_MESSAGE_DIST_TYPE } from '@/types/enum/message';
import { Message, MessageRecord } from '@/types/interface/entity';
import { ForwardPayload } from '@/types/interface/forward';
import { Friend, User } from '@/types/interface/user';

/**
 * 从原始消息构建转发载荷
 * @param message 原始消息
 * @param senderName 原始发送者昵称
 */
export function buildForwardPayload(message: MessageRecord, senderName: string): ForwardPayload {
  return {
    source_name: senderName,
    source_id: message.user_id,
    source_content_type: message.content_type,
    source_content: message.content,
    forward_time: Date.now(),
  };
}

/**
 * 构建转发消息的完整 Message 对象
 * @param payload 转发载荷
 * @param sender 当前用户（转发者）
 * @param target 目标联系人
 */
export function buildForwardMessage(
  payload: ForwardPayload,
  sender: User,
  target: Friend,
): Message {
  return {
    hash: md5(`${sender.id}_${target.fid}_${Date.now()}_forward`),
    user_id: sender.id,
    dist_id: target.fid,
    dist_type: ENUM_MESSAGE_DIST_TYPE.PRIVATE,
    content_type: ENUM_MESSAGE_CONTENT_TYPE.FORWARD,
    content: JSON.stringify(payload),
    create_time: Date.now(),
  };
}
