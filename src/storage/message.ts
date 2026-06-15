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

  deleteMessage(hash: string) {
    return this.query(async (realm) => {
      const user = await this.getMessage(hash);
      user && realm.delete(user);
    });
  }

  /**
   * 获取指定用户的所有消息，按时间降序排列
   */
  getAllMessages(uid: number): Promise<Realm.Results<Message>> {
    return this.query((realm) => {
      const messages = realm.objects('Message').filtered(`uid = ${uid}`).sorted('create_time', true);
      return messages as any;
    });
  }

  /**
   * 精确搜索：使用 Realm 原生 CONTAINS[c] 过滤（大小写不敏感子串匹配）
   */
  searchMessagesExact(uid: number, keyword: string): Promise<Realm.Results<Message>> {
    return this.query((realm) => {
      const messages = realm
        .objects('Message')
        .filtered(`uid = ${uid} AND content CONTAINS[c] $0`, keyword)
        .sorted('create_time', true);
      return messages as any;
    });
  }
}

export default new MessageStorage();
