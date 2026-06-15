import request from '@/utils/request';

export const GetUserUnreadMessage = () => request.get('/user/unreadMessage');
export const UpdateRemoteMessageStatus = (ids: number[], columns: { is_received?: 0 | 1; is_read?: 0 | 1 }) =>
  request.put('/message/status', { ids, columns });
// 上报某会话已读（标记对方发来的消息为已读），服务端返回回执并向其他设备广播 READ_SYNC
export const ReportConversationRead = (fid: number) => request.put('/message/read', { fid });
