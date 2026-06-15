import request from '@/utils/request';

export const BlockUser = (fid: number) => request.post('/user/block', { fid });
export const UnblockUser = (fid: number) => request.post('/user/unblock', { fid });
export const GetBlacklist = () => request.get('/user/blacklist');
