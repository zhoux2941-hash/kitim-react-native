import { ENUM_MESSAGE_STATUS } from '@/types/enum/message';
import { MessageRecord } from '@/types/interface/entity';

// 服务器消息行仍以 is_received/is_read 列表达状态，需在入口处映射到本地单一 status
export interface ServerStatusColumns {
  is_owner?: 0 | 1;
  is_received?: number | null;
  is_read?: number | null;
}

/**
 * 服务器行 → 本地单一 status（唯一真相）
 * is_read 优先；其次 is_received；出站无 received 标记视为已送达，入站默认已接收待读
 */
export function deriveStatus(row: ServerStatusColumns): ENUM_MESSAGE_STATUS {
  if (row.is_read) {
    return ENUM_MESSAGE_STATUS.READ;
  }
  if (row.is_received) {
    return ENUM_MESSAGE_STATUS.RECEIVED;
  }
  return row.is_owner ? ENUM_MESSAGE_STATUS.SENT : ENUM_MESSAGE_STATUS.RECEIVED;
}

/**
 * 出站气泡的状态文案（入站不展示，返回空串）
 */
export function statusLabel(status: ENUM_MESSAGE_STATUS): string {
  switch (status) {
    case ENUM_MESSAGE_STATUS.SENDING:
      return '发送中';
    case ENUM_MESSAGE_STATUS.SENT:
    case ENUM_MESSAGE_STATUS.RECEIVED:
      return '已送达';
    case ENUM_MESSAGE_STATUS.READ:
      return '已读';
    case ENUM_MESSAGE_STATUS.FAILED:
      return '发送失败';
    default:
      return '';
  }
}

/**
 * 入站且未读：未读数的唯一判定依据
 */
export function isUnread(record: MessageRecord): boolean {
  return !record.is_owner && record.status === ENUM_MESSAGE_STATUS.RECEIVED;
}

/**
 * 统计某会话(一组 hash)在 messageMap 中的未读条数
 */
export function countUnread(messageMap: Record<string, MessageRecord>, hashes: string[] = []): number {
  let total = 0;
  hashes.forEach((hash) => {
    const message = messageMap[hash];
    if (message && isUnread(message)) {
      total += 1;
    }
  });
  return total;
}
