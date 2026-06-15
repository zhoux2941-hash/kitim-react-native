import Realm from 'realm';
import { MessageRecord } from '@/types/interface/entity';
import { ENUM_MESSAGE_CONTENT_TYPE } from '@/types/enum/message';
import Storage from './base';

export type Message = Omit<MessageRecord, 'id' | 'user_id' | 'dist_id'> & {
  uid: number; // 所属用户
  fid: number;
};

// 全局消息搜索结果（已映射为普通对象，含会话方 fid）
export interface SearchMessageResult {
  hash: string;
  fid: number;
  content: string;
  content_type: ENUM_MESSAGE_CONTENT_TYPE;
  create_time: number;
  is_owner: 0 | 1;
}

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
   * 全局搜索当前用户(uid)所有会话的文本消息，按时间倒序返回
   * @param uid 当前用户 id
   * @param keyword 搜索关键词
   * @param exact 是否精确匹配（true=区分大小写，false=模糊/不区分大小写）
   */
  searchMessages(uid: number, keyword: string, exact = false): Promise<SearchMessageResult[]> {
    const kw = keyword.trim();
    if (!kw) {
      return Promise.resolve([]);
    }
    return this.query((realm) => {
      // CONTAINS[c] 不区分大小写（模糊）；CONTAINS 区分大小写（精确）
      const op = exact ? 'CONTAINS' : 'CONTAINS[c]';
      // 参数化传值，避免字符串拼接带来的转义/注入问题
      const results = realm
        .objects('Message')
        .filtered(`uid == $0 AND content_type == "text" AND content ${op} $1`, uid, kw)
        .sorted('create_time', true); // true = 降序 = 时间倒序
      // 映射成普通对象，避免在 React state 中持有 live Realm 对象
      return (results as any).map(
        (m: any): SearchMessageResult => ({
          hash: m.hash,
          fid: m.fid,
          content: m.content,
          content_type: m.content_type,
          create_time: m.create_time,
          is_owner: m.is_owner,
        }),
      );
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
