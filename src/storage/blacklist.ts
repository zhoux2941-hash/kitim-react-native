import Realm from 'realm';
import { BlacklistItem } from '@/types/interface/blacklist';
import Storage from './base';

class BlacklistStorage extends Storage {
  getBlacklist(uid: number): Promise<BlacklistItem[]> {
    return this.query((realm) => {
      const items = realm.objects('BlacklistItem');
      const result = items.filtered(`uid = ${uid}`);
      return result as any;
    });
  }

  addToBlacklist(item: BlacklistItem) {
    this.query((realm) => {
      realm.create('BlacklistItem', item, Realm.UpdateMode.All);
    });
  }

  removeFromBlacklist(uid: number, fid: number) {
    return this.query((realm) => {
      const items = realm.objects('BlacklistItem');
      const target = items.filtered(`uid = ${uid} AND fid = ${fid}`);
      if (target && target.length > 0) {
        realm.delete(target);
      }
    });
  }
}

export default new BlacklistStorage();
