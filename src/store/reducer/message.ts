import { Dispatch } from 'redux';
import { IAction } from '@/types/interface/redux';
import { MessageRecord } from '@/types/interface/entity';
import MessageStorage, { Message } from '@/storage/message';
import RecentMessageStorage from '@/storage/recentMessage';
import { GetUserUnreadMessage, UpdateRemoteMessageStatus } from '@/service';

export interface MessageState {
  totalMessage: number;
  recent: { fid: number; last_message: string; unreadNumber: number; unreadHashes?: string[] }[];
  messageMap: Record<string, MessageRecord>; // {hash, [message]}
  messages: Record<number, string[]>; // {fid: [hash]}
  currentChatUserId: number;
  unreadHashes: Record<number, string[]>; // {fid: [hash]} 每个对话的未读消息 hash 集合
}

const initialState: MessageState = {
  currentChatUserId: 0,
  totalMessage: 0,
  recent: [],
  messageMap: {},
  messages: {},
  unreadHashes: {},
};

const USER_CHAT_MESSAGE_LIMIT = 50;

export const UPDATE_MESSAGE_LIST = 'MESSAGE/UPDATE_MESSAGE_LIST';
export const RESET_CHAT_UNREAD_NUMBER = 'MESSAGE/RESET_CHAT_UNREAD_NUMBER';
export const UPDATE_MESSAGE_SENDING_STATUS = 'MESSAGE/UPDATE_MESSAGE_SENDING_STATUS';
export const UPDATE_CURRENT_CHAT_USER = 'MESSAGE/UPDATE_CURRENT_CHAT_USER';
export const INIT_MESSAGE_STORE = 'MESSAGE/INIT_MESSAGE_STORE';
export const RECLAIM_USER_MESSAGE = 'MESSAGE/RECLAIM_USER_MESSAGE';
export const SYNC_UNREAD_FROM_SERVER = 'MESSAGE/SYNC_UNREAD_FROM_SERVER';

// 退出时，清空所有数据
export const ResetMessageStore = async (dispatch: Dispatch) => {
  dispatch({
    type: INIT_MESSAGE_STORE,
    payload: { currentChatUserId: 0, totalMessage: 0, recent: [], messageMap: {}, messages: {}, unreadHashes: {} },
  });
};

// 从本地存储中恢复消息
export const RecoverMessageOnInit = () => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return;
    }

    const recent = await RecentMessageStorage.getData(user.currentUser.id);
    let totalMessage = 0;
    const messageMap: MessageState['messageMap'] = {};
    const messages: MessageState['messages'] = {};
    const unreadHashes: MessageState['unreadHashes'] = {};

    const pro = recent.map((item) => {
      return (async () => {
        const { fid } = item;
        const data = await MessageStorage.getFriendMessageByUid(user.currentUser.id, fid, USER_CHAT_MESSAGE_LIMIT);
        if (data && data.length) {
          messages[fid] = data.map((m) => {
            const temp: MessageRecord = {
              hash: m.hash,
              user_id: m.is_owner ? m.uid : m.fid,
              dist_id: m.is_owner ? m.fid : m.uid,
              dist_type: m.dist_type,
              content_type: m.content_type,
              content: m.content,
              is_received: m.is_received,
              is_sent: m.is_sent,
              create_time: m.create_time,
              status: m.status,
              is_owner: m.is_owner,
            };
            messageMap[temp.hash] = temp;
            return temp.hash;
          });
        }

        // 基于 hash 集合恢复未读数，过滤掉不在 messageMap 中的陈旧 hash
        const storedHashes = item.unreadHashes || [];
        const validHashes = storedHashes.filter((h: string) => !!messageMap[h]);
        unreadHashes[fid] = validHashes;
        // 用 hash 集合长度作为权威未读数
        item.unreadNumber = validHashes.length;
        totalMessage += validHashes.length;
      })();
    });
    await Promise.all(pro);
    dispatch({
      type: INIT_MESSAGE_STORE,
      payload: { recent, totalMessage, messageMap, messages, unreadHashes },
    });
  };
};

// 获取用户未读消息
export const GetUnreadMessage = () => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user } = getState();
    if (!user || !user.currentUser || !user.currentUser.id) {
      return;
    }
    const res = await GetUserUnreadMessage();
    if (res && res.errno === 200) {
      await dispatch({
        type: UPDATE_MESSAGE_LIST,
        payload: { list: res.data, isRead: false, currentUserId: user.currentUser.id },
      });
      return { success: true, errmsg: '', data: res.data };
    }
    return { success: false, offline: true, errmsg: res?.errmsg || '网络错误', data: null };
  };
};

export default (state = initialState, action: IAction) => {
  const { type, payload } = action;
  switch (type) {
    case UPDATE_MESSAGE_LIST:
      return updateMessageList(state, payload);
    case RESET_CHAT_UNREAD_NUMBER:
      return resetChatUnreadNumber(state, payload);
    case UPDATE_MESSAGE_SENDING_STATUS:
      return updateMessageSendingStatus(state, payload);
    case RECLAIM_USER_MESSAGE:
      return reclaimUserMessage(state, payload);
    case SYNC_UNREAD_FROM_SERVER:
      return syncUnreadFromServer(state, payload);
    default: {
      return { ...state, ...payload };
    }
  }
};

/**
 * 处理收到的消息
 * @param state
 * @param payload
 */
function updateMessageList(state: MessageState, payload: any) {
  const {
    list,
    isRead = false,
    currentUserId,
  }: { list: MessageRecord[]; isRead: boolean; currentUserId: number } = payload;

  const { messages, recent, messageMap, currentChatUserId } = state;
  const unreadHashes: Record<number, string[]> = { ...state.unreadHashes };
  let { totalMessage } = state;
  const ids: number[] = [];

  list.forEach((item) => {
    const { hash } = item;
    if (!hash) {
      return;
    }

    const fid = item.is_owner ? item.dist_id : item.user_id;
    const uid = item.is_owner ? item.user_id : item.dist_id;
    const isCurrentChatUser = currentChatUserId === +fid;
    const shouldUpdateUnread = !isRead && !isCurrentChatUser;

    item.is_received = 1;

    // 该消息已存在，属于重复消息，更新该消息但不再进行后续处理
    if (messageMap[hash]) {
      messageMap[hash] = item;
      return;
    }

    // 非重复消息：收集 id 用于向服务器确认接收
    item.id && ids.push(item.id);

    // 基于 hash 集合的幂等未读计数：同一 hash 只计一次
    let isUnreadNew = false;
    if (shouldUpdateUnread) {
      const fidHashes = unreadHashes[fid] || [];
      if (!fidHashes.includes(hash)) {
        unreadHashes[fid] = [...fidHashes, hash];
        totalMessage += 1;
        isUnreadNew = true;
      }
    }

    messageMap[hash] = item;
    // 处理最近联系人
    const rIndex = recent.findIndex((i) => i.fid === fid);
    let unreadNumber = 0;
    if (rIndex !== -1) {
      unreadNumber = recent[rIndex].unreadNumber;
      recent.splice(rIndex, 1);
    }
    if (isUnreadNew) {
      unreadNumber += 1;
    }
    recent.unshift({
      fid,
      last_message: hash,
      unreadNumber,
      unreadHashes: unreadHashes[fid] || [],
    });
    // 处理消息列表
    const mItem = messages[fid];
    if (!mItem || !mItem.length) {
      messages[fid] = [hash];
    } else if (!mItem.find((i) => i === hash)) {
      messages[fid].push(hash);
    }

    // 存储消息到数据库
    const m: Message = { ...item, fid, uid };
    MessageStorage.saveMessage(m, true);
  });

  // 向服务器更新消息已接收状态
  UpdateRemoteMessageStatus(ids, { is_received: 1 });
  // 存储最近联系人到数据库
  RecentMessageStorage.saveData(currentUserId, recent);

  return {
    ...state,
    messages: { ...messages },
    messageMap: { ...messageMap },
    recent: [...recent],
    totalMessage,
    unreadHashes,
  };
}

/**
 * 将某个对话的未读数置为零
 * @param state
 * @param payload
 */
function resetChatUnreadNumber(state: MessageState, payload: any) {
  const { fid, currentUserId }: { fid: number; currentUserId: number } = payload;
  let { totalMessage, recent } = state;
  const unreadHashes = { ...state.unreadHashes };
  const index = recent.findIndex((i) => i.fid === fid);
  if (index !== -1) {
    totalMessage -= recent[index].unreadNumber;
    recent[index].unreadNumber = 0;
    recent[index].unreadHashes = [];
  }
  // 清空该对话的未读 hash 集合
  unreadHashes[fid] = [];
  RecentMessageStorage.saveData(currentUserId, recent);
  return {
    ...state,
    totalMessage,
    recent: [...recent],
    unreadHashes,
  };
}

/**
 * 冷启动对账：以服务端未读消息集合为权威，幂等合并本地未读状态
 * 在服务端拉取 (GetUnreadMessage) 完成后调用，消除 Realm 恢复与增量拉取之间的重复计数
 * @param state
 * @param payload
 */
function syncUnreadFromServer(state: MessageState, payload: any) {
  const {
    list,
    currentUserId,
  }: { list: MessageRecord[]; currentUserId: number } = payload;

  const { recent } = state;
  const unreadHashes: Record<number, string[]> = {};

  // 1. 按 fid 分组服务端未读消息的 hash
  list.forEach((item: MessageRecord) => {
    if (!item.hash) { return; }
    const fid = item.is_owner ? item.dist_id : item.user_id;
    if (!unreadHashes[fid]) {
      unreadHashes[fid] = [];
    }
    if (!unreadHashes[fid].includes(item.hash)) {
      unreadHashes[fid].push(item.hash);
    }
  });

  // 2. 对不在服务端返回列表中的对话，清空本地未读（服务端说没有就是没有）
  recent.forEach((item) => {
    if (!unreadHashes[item.fid]) {
      unreadHashes[item.fid] = [];
    }
  });

  // 3. 重新计算每个对话的未读数和全局未读总数
  let totalMessage = 0;
  recent.forEach((item) => {
    const hashes = unreadHashes[item.fid] || [];
    item.unreadNumber = hashes.length;
    item.unreadHashes = hashes;
    totalMessage += hashes.length;
  });

  // 4. 持久化对账后的最近联系人
  RecentMessageStorage.saveData(currentUserId, recent);

  return {
    ...state,
    recent: [...recent],
    totalMessage,
    unreadHashes,
  };
}

/**
 * 更新本地消息已发送状态
 * @param state
 * @param payload
 */
function updateMessageSendingStatus(state: MessageState, payload: any) {
  const { hash, succeeded }: { fid: number; hash: string; succeeded: boolean } = payload;
  const { messageMap } = state;
  if (messageMap[hash] && succeeded) {
    messageMap[hash].is_sent = 1;
  }
  return {
    ...state,
    messageMap: { ...messageMap },
  };
}

/**
 * 用户退出界面时，回收消息列表中超过50条部分，优化性能
 * @param state
 * @param payload
 */
function reclaimUserMessage(state: MessageState, payload: any) {
  const { fid }: { fid: number } = payload;
  const { messageMap, messages } = state;
  const userMessage = messages[fid];
  if (!userMessage || userMessage.length <= USER_CHAT_MESSAGE_LIMIT) {
    return state;
  }
  const deleteItems = userMessage.splice(0, userMessage.length - USER_CHAT_MESSAGE_LIMIT);
  deleteItems.forEach((hash) => {
    delete messageMap[hash];
  });
  return {
    ...state,
    messageMap: { ...messageMap },
    messages: { ...messages },
  };
}
