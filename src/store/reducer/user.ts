import AsyncStorage from '@react-native-async-storage/async-storage';
import { Dispatch } from 'redux';
import FriendStorage, { FriendInfo } from '@/storage/user';
import UserFriendStorage from '@/storage/userFriend';
import BlacklistStorage from '@/storage/blacklist';
import { Friend, User, UserFriendRequest } from '@/types/interface/user';
import { BlacklistUser } from '@/types/interface/blacklist';
import { IAction } from '@/types/interface/redux';
import { CURRENT_USER_KEY } from '@/storage';
import { GetUserInfo, GetUserFriend, UserSign, UserLogout, GetUserFriendRequest, BlockUser, UnblockUser, GetBlacklistApi } from '@/service';
import { ResetMessageStore, RESET_CHAT_UNREAD_NUMBER } from './message';

export interface UserState {
  currentUser?: User;
  friendMap: Record<number, Friend>;
  friendList: { key: string; list: number[] }[];
  userFriendRequest: UserFriendRequest[];
  userFriendRequestCount: number;
  blacklist: number[];
  blacklistMap: Record<number, BlacklistUser>;
}

const initialState: UserState = {
  currentUser: undefined,
  friendMap: {},
  friendList: [],
  userFriendRequest: [],
  userFriendRequestCount: 0,
  blacklist: [],
  blacklistMap: {},
};

export const SET_CURRENT_USER = 'USER/SET_CURRENT_USER';
export const SET_FRIEND_MAP = 'USER/SET_FRIEND_MAP';
export const SET_FRIEND_LIST = 'USER/SET_FRIEND_LIST';
export const SET_USER_FRIEND_REQUEST = 'USER/SET_USER_FRIEND_REQUEST';
export const INIT_USER_STATE = 'USER/INIT_USER_STATE';
export const SET_BLACKLIST = 'USER/SET_BLACKLIST';

// 退出清空数据
export const ResetUserStore = async (dispatch: Dispatch) => {
  await AsyncStorage.removeItem(CURRENT_USER_KEY);
  dispatch({
    type: INIT_USER_STATE,
    payload: {
      currentUser: undefined,
      friendMap: {},
      friendList: [],
      userFriendRequest: [],
      userFriendRequestCount: 0,
      blacklist: [],
      blacklistMap: {},
    },
  });
};

// 初始化恢复
export const RecoverUserInfoOnInit = () => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return;
    }

    let tmp1 = await UserFriendStorage.getData(user.currentUser.id);
    let tmp2 = await FriendStorage.getAllFriend(user.currentUser.id);
    if (tmp1 && tmp2 && tmp2.length) {
      let tmp3: Record<number, Friend> = {};
      tmp2.forEach((i: any) => {
        tmp3[i.fid] = i;
      });
      dispatch({ type: SET_FRIEND_MAP, payload: { friendMap: tmp3 } });
      dispatch({ type: SET_FRIEND_LIST, payload: { friendList: tmp1 } });
    }
  };
};

export const AutoLogin = () => {
  return async (dispatch: Dispatch) => {
    const userStr = await AsyncStorage.getItem(CURRENT_USER_KEY);
    const user: User | null = userStr ? JSON.parse(userStr) : null;
    if (!user) {
      return { success: false, errmsg: '登陆已失效' };
    }

    dispatch({ type: SET_CURRENT_USER, payload: { currentUser: user } });
    const res = await GetUserInfo();

    if (res && res.errno === 200) {
      AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(res.data));
      dispatch({ type: SET_CURRENT_USER, payload: { currentUser: res.data } });
      return { success: true, errmsg: '' };
    } else if (res?.errno === 401) {
      await ResetUserStore(dispatch);
      await ResetMessageStore(dispatch);
      return { success: false, errmsg: '登陆已失效' };
    }
    return { success: true, errmsg: res?.errmsg || '网络错误' };
  };
};

export const UserLogin = (payload: { mobile: string; password: string }) => {
  return async (dispatch: Dispatch) => {
    const { mobile, password } = payload;
    const res = await UserSign(mobile, password);
    if (res && res.errno === 200) {
      AsyncStorage.setItem(CURRENT_USER_KEY, JSON.stringify(res.data));
      dispatch({ type: SET_CURRENT_USER, payload: { currentUser: res.data } });
      return { success: true, errmsg: '' };
    }
    return { success: false, errmsg: res?.errmsg || '网络错误' };
  };
};

export const Logout = () => {
  return async (dispatch: Dispatch) => {
    const res = await UserLogout();

    if (res) {
      await ResetUserStore(dispatch);
      await ResetMessageStore(dispatch);
      return { success: true, errmsg: '' };
    }
    return { success: false, errmsg: res?.errmsg || '网络错误' };
  };
};

export const GetUserFriendList = () => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return;
    }
    const res = await GetUserFriend();

    if (res && res.errno === 200) {
      const { data }: { data: { key: string; list: Friend[] }[] } = res;
      const map: Record<number, FriendInfo> = {};
      const list = data.map((item) => {
        const l = item.list.map((f) => {
          map[f.fid] = { uid: user.currentUser.id, ...f };
          return f.fid;
        });
        return {
          ...item,
          list: l,
        };
      });
      if (list.length) {
        UserFriendStorage.saveData(user.currentUser.id, list);
        FriendStorage.saveFriendList(Object.values(map));
        dispatch({ type: SET_FRIEND_MAP, payload: { friendMap: map } });
        dispatch({ type: SET_FRIEND_LIST, payload: { friendList: list } });
      }
      return { success: true, errmsg: '' };
    }
    return { success: false, errmsg: res?.errmsg || '网络错误' };
  };
};

export const InitUserFriendRequest = () => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    const res = await GetUserFriendRequest();
    if (res && res.errno === 200) {
      const blacklist: number[] = user?.blacklist || [];
      const filtered = (res.data || []).filter((item: any) => !blacklist.includes(item.uid));
      let userFriendRequestCount = 0;
      filtered.forEach((item: any) => {
        if (item.status === 0) {
          userFriendRequestCount += 1;
        }
      });
      dispatch({
        type: SET_USER_FRIEND_REQUEST,
        payload: { userFriendRequest: filtered, userFriendRequestCount },
      });
      return { success: true, errmsg: '' };
    }
    return { success: false, errmsg: res?.errmsg || '网络错误' };
  };
};

export const RecoverBlacklistOnInit = () => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return;
    }
    const list = await BlacklistStorage.getBlacklist(user.currentUser.id);
    const blacklistMap: Record<number, BlacklistUser> = {};
    const blacklist: number[] = [];
    list.forEach((item) => {
      blacklist.push(item.fid);
      blacklistMap[item.fid] = item;
    });
    dispatch({ type: SET_BLACKLIST, payload: { blacklist, blacklistMap } });
  };
};

export const FetchBlacklist = () => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return;
    }
    const res = await GetBlacklistApi();
    if (res && res.errno === 200) {
      const data: BlacklistUser[] = res.data || [];
      const blacklistMap: Record<number, BlacklistUser> = {};
      const blacklist: number[] = [];
      data.forEach((item) => {
        blacklist.push(item.fid);
        blacklistMap[item.fid] = item;
      });
      BlacklistStorage.clearBlacklist(user.currentUser.id);
      data.forEach((item) => BlacklistStorage.addBlockedUser(user.currentUser.id, item));
      dispatch({ type: SET_BLACKLIST, payload: { blacklist, blacklistMap } });
      return { success: true, errmsg: '' };
    }
    return { success: false, errmsg: res?.errmsg || '网络错误' };
  };
};

export const BlockUserAction = (fid: number) => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return { success: false, errmsg: '' };
    }
    const res = await BlockUser(fid);
    if (res && res.errno === 200) {
      const friendInfo = user.friendMap[fid];
      const blockedUser: BlacklistUser = {
        fid,
        nickname: friendInfo?.nickname || '',
        avatar: friendInfo?.avatar || '',
        create_time: +new Date(),
      };
      const newBlacklist = [...(user.blacklist || []), fid];
      const newBlacklistMap = { ...(user.blacklistMap || {}), [fid]: blockedUser };

      BlacklistStorage.addBlockedUser(user.currentUser.id, blockedUser);
      dispatch({ type: SET_BLACKLIST, payload: { blacklist: newBlacklist, blacklistMap: newBlacklistMap } });
      dispatch({ type: RESET_CHAT_UNREAD_NUMBER, payload: { fid, currentUserId: user.currentUser.id } });

      return { success: true, errmsg: '' };
    }
    return { success: false, errmsg: res?.errmsg || '网络错误' };
  };
};

export const UnblockUserAction = (fid: number) => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return { success: false, errmsg: '' };
    }
    const res = await UnblockUser(fid);
    if (res && res.errno === 200) {
      const newBlacklist = (user.blacklist || []).filter((id: number) => id !== fid);
      const newBlacklistMap = { ...(user.blacklistMap || {}) };
      delete newBlacklistMap[fid];

      BlacklistStorage.removeBlockedUser(user.currentUser.id, fid);
      dispatch({ type: SET_BLACKLIST, payload: { blacklist: newBlacklist, blacklistMap: newBlacklistMap } });
      return { success: true, errmsg: '' };
    }
    return { success: false, errmsg: res?.errmsg || '网络错误' };
  };
};

export default (state = initialState, action: IAction) => {
  const { type, payload } = action;
  switch (type) {
    default: {
      return { ...state, ...payload };
    }
  }
};
