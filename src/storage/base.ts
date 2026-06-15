import Realm, { ObjectClass, ObjectSchema } from 'realm';
import { ENUM_MESSAGE_STATUS } from '@/types/enum/message';

const FriendSchema: ObjectSchema = {
  name: 'Friend',
  primaryKey: 'fid',
  properties: {
    uid: { type: 'int', indexed: true },
    fid: { type: 'int', indexed: true },
    nickname: { type: 'string' },
    remark: { type: 'string' },
    mobile: { type: 'int', optional: true },
    sex: { type: 'int' },
    avatar: { type: 'string' },
    client_id: { type: 'string', optional: true },
    client_type: { type: 'string', optional: true },
    status: { type: 'int' },
  },
};

const UserFriendSchema: ObjectSchema = {
  name: 'UserFriend',
  primaryKey: 'uid',
  properties: {
    uid: { type: 'int', indexed: true },
    data: { type: 'string' },
  },
};

const MessageSchema = {
  name: 'Message',
  primaryKey: 'hash',
  properties: {
    uid: { type: 'int', indexed: true },
    fid: { type: 'int', indexed: true },
    hash: { type: 'string', indexed: true },
    dist_type: { type: 'int' },
    content_type: { type: 'string' },
    content: { type: 'string' },
    create_time: { type: 'int' },
    status: { type: 'int', optional: true }, // ENUM_MESSAGE_STATUS，单一真相
    is_owner: { type: 'int' },
  },
};

const RecentMessageSchema = {
  name: 'RecentMessage',
  primaryKey: 'uid',
  properties: {
    uid: { type: 'int', indexed: true },
    data: { type: 'string' },
  },
};

export default class Storage {
  private realm!: Realm;
  private schema: (ObjectClass | ObjectSchema)[] = [FriendSchema, UserFriendSchema, MessageSchema, RecentMessageSchema];
  private version: number = 12;

  constructor() {
    this.init();
  }

  public close() {
    this.realm.close();
  }

  private async init() {
    if (!this.realm || this.realm.isClosed) {
      this.realm = await Realm.open({
        schema: this.schema,
        schemaVersion: this.version,
        // v12：is_received/is_sent 合并进单一 status。回填历史行，按方向归位，
        // 避免历史入站消息被重新计为未读（点亮角标）。
        onMigration: (oldRealm: Realm, newRealm: Realm) => {
          if (oldRealm.schemaVersion < 12) {
            const oldMessages = oldRealm.objects('Message');
            const newMessages = newRealm.objects('Message');
            for (let i = 0; i < newMessages.length; i += 1) {
              const oldM: any = oldMessages[i];
              const newM: any = newMessages[i];
              if (newM.status === null || newM.status === undefined) {
                newM.status = oldM.is_owner ? ENUM_MESSAGE_STATUS.SENT : ENUM_MESSAGE_STATUS.READ;
              }
            }
          }
        },
      });
    }
  }

  public deleteAll() {
    return this.query((realm) => {
      realm.deleteAll();
    });
  }

  protected async query<T>(callback: (realm: Realm) => Promise<T> | T): Promise<T> {
    await this.init();
    return new Promise((resolve, reject) => {
      this.realm.write(async () => {
        try {
          const res = await callback(this.realm);
          resolve(res);
        } catch (error) {
          reject(error);
        }
      });
    });
  }
}
