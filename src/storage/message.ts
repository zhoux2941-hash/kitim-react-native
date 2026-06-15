import Realm from 'realm';
import { MessageRecord } from '@/types/interface/entity';
import Storage from './base';

export type Message = Omit<MessageRecord, 'id' | 'user_id' | 'dist_id'> & {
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

  getMessage(hash: string) {
    return this.query((realm) => {
      const userList = realm.objects('Message');
      const user = userList.filtered(`hash = ${hash}`);
      return user && user[0];
    });
  }

  /**
   * 获取某对话中早于指定时间戳的消息（游标分页）
   * @param uid        当前用户 ID
   * @param fid        对话 ID
   * @param beforeTime 时间游标（不包含该时间点的消息）
   * @param limit      每页条数，默认 20
   */
  getMessagesBeforeTime(uid: number, fid: number, beforeTime: number, limit = 20): Promise<any[]> {
    return this.query((realm) => {
      const messages = realm
        .objects('Message')
        .filtered(`uid = ${uid} AND fid = ${fid} AND create_time < ${beforeTime}`)
        .sorted('create_time', true)
        .slice(0, limit);
      return [...messages].reverse();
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
