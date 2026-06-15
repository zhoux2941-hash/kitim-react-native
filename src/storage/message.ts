import Realm from 'realm';
import { MessageRecord } from '@/types/interface/entity';
import Storage from './base';

export type Message = Omit<MessageRecord, 'user_id' | 'dist_id'> & {
  uid: number; // 所属用户
  fid: number;
};

class MessageStorage extends Storage {
  saveMessage(message: Message, update = false) {
    this.query((realm) => {
      realm.create('Message', message, update ? Realm.UpdateMode.Modified : Realm.UpdateMode.All);
    });
  }

  getFriendMessageByUid(uid: number, fid: number, limit = 50): Promise<Realm.Results<Message>> {
    return this.query((realm) => {
      const messages = realm
        .objects('Message')
        .filtered(`uid = ${uid} AND fid = ${fid} LIMIT (${limit})`)
        .sorted('create_time');
      return messages as any;
    });
  }

  /**
   * 获取某会话中未读消息的服务器 ID 列表
   * @param uid 当前用户 ID
   * @param fid 对方用户 ID
   * @returns 有服务器 id 的未读消息 id 数组
   */
  getUnreadMessageIds(uid: number, fid: number): Promise<number[]> {
    return this.query((realm) => {
      const messages = realm
        .objects<{ id: number | null; is_owner: number; is_read: number | null }>('Message')
        .filtered(`uid = ${uid} AND fid = ${fid} AND is_owner = 0 AND (is_read = null OR is_read = 0)`);
      return messages.filter((m) => m.id != null).map((m) => m.id as number);
    });
  }

  /**
   * 批量将消息标记为已读并持久化
   */
  markMessagesRead(hashes: string[]) {
    this.query((realm) => {
      hashes.forEach((hash) => {
        const existing = realm.objectForPrimaryKey<{ is_read: number }>('Message', hash);
        if (existing) {
          existing.is_read = 1;
        }
      });
    });
  }

  getMessage(hash: string) {
    return this.query((realm) => {
      const userList = realm.objects('Message');
      const user = userList.filtered(`hash = ${hash}`);
      return user && user[0];
    });
  }

  deleteMessage(hash: string) {
    return this.query(async (realm) => {
      const user = await this.getMessage(hash);
      user && realm.delete(user);
    });
  }
}

export default new MessageStorage();
