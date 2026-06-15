import dayjs from 'dayjs';
import config from '@/config';

/**
 * 将消息中的图片地址补全为完整 URL。
 * 已是绝对地址（http/https/file/data）的原样返回，否则用 config.mediaBaseUrl 作为前缀。
 */
export const resolveImageUrl = (content: string): string => {
  if (!content) {
    return content;
  }
  if (/^(https?:)?\/\//i.test(content) || content.startsWith('file://') || content.startsWith('data:')) {
    return content;
  }
  const base = (config.mediaBaseUrl || '').replace(/\/+$/, '');
  return `${base}/${content.replace(/^\/+/, '')}`;
};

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
