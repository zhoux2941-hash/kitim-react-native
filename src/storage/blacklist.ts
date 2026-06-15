import Realm from 'realm';
import { BlacklistUser } from '@/types/interface/blacklist';
import Storage from './base';

class BlacklistStorage extends Storage {
  getBlacklist(uid: number): Promise<BlacklistUser[]> {
    return this.query((realm) => {
      const items = realm.objects('Blacklist').filtered(`uid = ${uid}`);
      return Array.from(items).map((item: any) => ({
        fid: item.fid,
        nickname: item.nickname,
        avatar: item.avatar,
        create_time: item.create_time,
      }));
    });
  }

  addBlockedUser(uid: number, user: BlacklistUser) {
    this.query((realm) => {
      realm.create(
        'Blacklist',
        {
          id: `${uid}_${user.fid}`,
          uid,
          fid: user.fid,
          nickname: user.nickname,
          avatar: user.avatar,
          create_time: user.create_time,
        },
        Realm.UpdateMode.All,
      );
    });
  }

  removeBlockedUser(uid: number, fid: number) {
    return this.query((realm) => {
      const items = realm.objects('Blacklist').filtered(`uid = ${uid} AND fid = ${fid}`);
      if (items && items.length > 0) {
        realm.delete(items[0]);
      }
    });
  }

  clearBlacklist(uid: number) {
    return this.query((realm) => {
      const items = realm.objects('Blacklist').filtered(`uid = ${uid}`);
      if (items && items.length > 0) {
        realm.delete(items);
      }
    });
  }
}

export default new BlacklistStorage();
