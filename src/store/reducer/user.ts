import AsyncStorage from '@react-native-async-storage/async-storage';
import { Dispatch } from 'redux';
import FriendStorage, { FriendInfo } from '@/storage/user';
import UserFriendStorage from '@/storage/userFriend';
import BlacklistStorage from '@/storage/blacklist';
import { Friend, User, UserFriendRequest } from '@/types/interface/user';
import { IAction } from '@/types/interface/redux';
import { CURRENT_USER_KEY } from '@/storage';
import { GetUserInfo, GetUserFriend, UserSign, UserLogout, GetUserFriendRequest, BlockUser as BlockUserAPI, UnblockUser as UnblockUserAPI } from '@/service';
import { ResetMessageStore } from './message';

export interface UserState {
  currentUser?: User;
  friendMap: Record<number, Friend>;
  friendList: { key: string; list: number[] }[];
  userFriendRequest: UserFriendRequest[];
  userFriendRequestCount: number;
  blacklist: number[];
}

const initialState: UserState = {
  currentUser: undefined,
  friendMap: {},
  friendList: [],
  userFriendRequest: [],
  userFriendRequestCount: 0,
  blacklist: [],
};

export const SET_CURRENT_USER = 'USER/SET_CURRENT_USER';
export const SET_FRIEND_MAP = 'USER/SET_FRIEND_MAP';
export const SET_FRIEND_LIST = 'USER/SET_FRIEND_LIST';
export const SET_USER_FRIEND_REQUEST = 'USER/SET_USER_FRIEND_REQUEST';
export const INIT_USER_STATE = 'USER/INIT_USER_STATE';
export const SET_BLACKLIST = 'USER/SET_BLACKLIST';
export const BLOCK_USER = 'USER/BLOCK_USER';
export const UNBLOCK_USER = 'USER/UNBLOCK_USER';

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

    await dispatch(InitBlacklist() as any);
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
  return async (dispatch: Dispatch) => {
    const res = await GetUserFriendRequest();
    if (res && res.errno === 200) {
      let userFriendRequestCount = 0;
      (res.data || []).forEach((item: any) => {
        if (item.status === 0) {
          userFriendRequestCount += 1;
        }
      });
      dispatch({
        type: SET_USER_FRIEND_REQUEST,
        payload: { userFriendRequest: res.data || [], userFriendRequestCount },
      });
      return { success: true, errmsg: '' };
    }
    return { success: false, errmsg: res?.errmsg || '网络错误' };
  };
};

// 初始化黑名单
export const InitBlacklist = () => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return;
    }
    const items = await BlacklistStorage.getBlacklist(user.currentUser.id);
    const blacklist = (items || []).map((item: any) => item.fid);
    dispatch({ type: SET_BLACKLIST, payload: { blacklist } });
  };
};

// 拉黑用户
export const BlockUserThunk = (fid: number) => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    const uid = user.currentUser?.id;
    if (!uid) return { success: false, errmsg: '未登录' };

    await BlockUserAPI(fid);

    BlacklistStorage.addToBlacklist({
      uid,
      fid,
      uid_fid: `${uid}_${fid}`,
      blocked_time: Date.now(),
    });

    const blacklist = [...(user.blacklist || []), fid];
    dispatch({ type: BLOCK_USER, payload: { blacklist, fid, currentUserId: uid } });

    return { success: true, errmsg: '' };
  };
};

// 解除拉黑
export const UnblockUserThunk = (fid: number) => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    const uid = user.currentUser?.id;
    if (!uid) return { success: false, errmsg: '未登录' };

    await UnblockUserAPI(fid);

    BlacklistStorage.removeFromBlacklist(uid, fid);

    const blacklist = (user.blacklist || []).filter((id: number) => id !== fid);
    dispatch({ type: UNBLOCK_USER, payload: { blacklist, fid, currentUserId: uid } });

    return { success: true, errmsg: '' };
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
