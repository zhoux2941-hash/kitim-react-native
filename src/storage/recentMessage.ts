import Realm from 'realm';
import Storage from './base';

type RecentItem = { fid: number; last_message: string; unreadNumber: number; unreadHashes?: string[] };

class RecentMessageStorage extends Storage {
  getData(uid: number): Promise<RecentItem[]> {
    return this.query((realm) => {
      const dataList = realm.objects('RecentMessage');
      const data = dataList.filtered(`uid = ${uid}`);
      if (!data || !data[0]) {
        return [];
      }
      return JSON.parse((data[0] as any).data);
    });
  }

  saveData(uid: number, data: RecentItem[]) {
    this.query((realm) => {
      realm.create('RecentMessage', { uid, data: JSON.stringify(data) }, Realm.UpdateMode.All);
    });
  }

  removeData(uid: number) {
    return this.query(async (realm) => {
      const data = await this.getData(uid);
      data && realm.delete(data);
    });
  }
}

export default new RecentMessageStorage();
