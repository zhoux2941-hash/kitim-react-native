import dayjs from 'dayjs';
import { ENUM_MESSAGE_CONTENT_TYPE } from '@/types/enum/message';
import { MessageRecord, QuoteSnapshot } from '@/types/interface/entity';

export const isPhoneNumber = (number: number | string) => {
  return /^(0|86|17951)?(13[0-9]|15[012356789]|166|17[3678]|18[0-9]|14[57]|19[0-9])[0-9]{8}$/.test('' + number);
};

export const encryptPhoneNumber = (number: number) => {
  return (number + '').replace(/^(\d{3})(\d{4})(\d{4})/, '$1****$2');
};

export const formatTime = (dateNumber?: number | Date | string): string => {
  if (!dateNumber) {
    return '';
  }
  const now = Date.now();
  const timer = dateNumber ? +dayjs(dateNumber) : now;
  const date = new Date(timer);
  const interval = Math.floor((now - timer) / 1000); // 秒
  const current = new Date();
  if (interval < 60) {
    return '刚刚';
  } else if (interval < 3600) {
    return `${Math.floor(interval / 60)}分钟前`;
  } else if (interval < 86400) {
    return `${Math.floor(interval / 3600)}小时前`;
  } else if (interval < 3 * 86400) {
    return `${Math.floor(interval / 86400)}天前`;
  } else if (current.getFullYear() === date.getFullYear()) {
    return dayjs(date).format('MM-DD');
  } else {
    return dayjs(date).format('YYYY-MM-DD');
  }
};

const QUOTE_SUMMARY_MAX = 50;

// 将一条消息归纳为简短的展示文本（用于引用预览）
export const summarizeMessage = (msg: { content_type: ENUM_MESSAGE_CONTENT_TYPE; content: string }): string => {
  switch (msg.content_type) {
    case ENUM_MESSAGE_CONTENT_TYPE.IMAGE:
      return '[图片]';
    case ENUM_MESSAGE_CONTENT_TYPE.AUDIO:
      return '[语音]';
    case ENUM_MESSAGE_CONTENT_TYPE.VIDEO:
      return '[视频]';
    case ENUM_MESSAGE_CONTENT_TYPE.TEXT:
    default:
      return (msg.content || '').trim();
  }
};

// 由原消息构建“引用快照”：自包含、冻结，渲染时不依赖原消息后续是否被撤回/删除/回收
export const buildQuoteSnapshot = (msg: MessageRecord): QuoteSnapshot => {
  const summary = summarizeMessage(msg);
  return {
    hash: msg.hash,
    content_type: msg.content_type,
    summary: summary.length > QUOTE_SUMMARY_MAX ? `${summary.slice(0, QUOTE_SUMMARY_MAX)}…` : summary,
    is_owner: msg.is_owner,
  };
};

// 解析引用块展示内容；快照缺失/损坏时稳定退化为占位文本，永不空白或崩溃
export const resolveQuoteDisplay = (
  quote: QuoteSnapshot | undefined,
  names: { selfName: string; friendName: string },
): { author: string; text: string } | null => {
  if (!quote) {
    return null;
  }
  return {
    author: quote.is_owner ? names.selfName : names.friendName,
    text: quote.summary || '[消息不可用]',
  };
};
