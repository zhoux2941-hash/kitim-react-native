import { Dispatch } from 'redux';
import { IAction } from '@/types/interface/redux';
import { MessageRecord } from '@/types/interface/entity';
import MessageStorage, { Message } from '@/storage/message';
import RecentMessageStorage from '@/storage/recentMessage';
import { GetUserUnreadMessage, UpdateRemoteMessageStatus } from '@/service';

export interface MessageState {
  totalMessage: number;
  recent: { fid: number; last_message: string; unreadNumber: number }[];
  messageMap: Record<string, MessageRecord>; // {hash, [message]}
  messages: Record<number, string[]>; // {fid: [hash]}
  currentChatUserId: number;
  hasMoreHistory: Record<number, boolean>; // {fid: boolean}
}

const initialState: MessageState = {
  currentChatUserId: 0,
  totalMessage: 0,
  recent: [],
  messageMap: {},
  messages: {},
  hasMoreHistory: {},
};

const USER_CHAT_MESSAGE_LIMIT = 50;
const HISTORY_PAGE_SIZE = 20;

export const UPDATE_MESSAGE_LIST = 'MESSAGE/UPDATE_MESSAGE_LIST';
export const RESET_CHAT_UNREAD_NUMBER = 'MESSAGE/RESET_CHAT_UNREAD_NUMBER';
export const UPDATE_MESSAGE_SENDING_STATUS = 'MESSAGE/UPDATE_MESSAGE_SENDING_STATUS';
export const UPDATE_CURRENT_CHAT_USER = 'MESSAGE/UPDATE_CURRENT_CHAT_USER';
export const INIT_MESSAGE_STORE = 'MESSAGE/INIT_MESSAGE_STORE';
export const RECLAIM_USER_MESSAGE = 'MESSAGE/RECLAIM_USER_MESSAGE';
export const PREPEND_HISTORY_MESSAGES = 'MESSAGE/PREPEND_HISTORY_MESSAGES';

// 退出时，清空所有数据
export const ResetMessageStore = async (dispatch: Dispatch) => {
  dispatch({
    type: INIT_MESSAGE_STORE,
    payload: { currentChatUserId: 0, totalMessage: 0, recent: [], messageMap: {}, messages: {} },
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
    const hasMoreHistory: Record<number, boolean> = {};

    const pro = recent.map((item) => {
      return (async () => {
        const { fid, unreadNumber } = item;
        totalMessage += unreadNumber || 0;
        const data = await MessageStorage.getFriendMessageByUid(user.currentUser.id, fid, USER_CHAT_MESSAGE_LIMIT);
        if (data && data.length) {
          hasMoreHistory[fid] = data.length >= USER_CHAT_MESSAGE_LIMIT;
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
      })();
    });
    await Promise.all(pro);
    dispatch({ type: INIT_MESSAGE_STORE, payload: { recent, totalMessage, messageMap, messages, hasMoreHistory } });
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
      return { success: true, errmsg: '' };
    }
    return { success: false, offline: true, errmsg: res?.errmsg || '网络错误' };
  };
};

// 从本地数据库加载更早的历史消息
export const LoadHistoryMessages = (fid: number) => {
  return async (dispatch: Dispatch, getState: any) => {
    const { user, message } = getState();
    if (!user?.currentUser?.id) return;

    const uid = user.currentUser.id;
    const currentMessages: string[] | undefined = message.messages[fid];

    // 取当前最早消息的 create_time 作为分页游标
    let beforeTime: number | undefined;
    if (currentMessages && currentMessages.length > 0) {
      const oldestHash = currentMessages[0];
      const oldestMsg = message.messageMap[oldestHash];
      if (oldestMsg) {
        beforeTime = oldestMsg.create_time;
      }
    }
    if (beforeTime === undefined) return;

    const olderMessages = await MessageStorage.getMessagesBeforeTime(uid, fid, beforeTime, HISTORY_PAGE_SIZE);

    const list: MessageRecord[] = olderMessages.map((m: Message) => ({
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
    }));

    dispatch({ type: PREPEND_HISTORY_MESSAGES, payload: { fid, list } });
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
    case PREPEND_HISTORY_MESSAGES:
      return prependHistoryMessages(state, payload);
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
    item.id && ids.push(item.id);

    // 该消息已存在，属于重复消息，更新该消息但不再进行后续处理
    if (messageMap[hash]) {
      messageMap[hash] = item;
      return;
    }
    if (shouldUpdateUnread) {
      totalMessage += 1;
    }
    messageMap[hash] = item;
    // 处理最近联系人
    const rIndex = recent.findIndex((i) => i.fid === fid);
    let unreadNumber = 0;
    if (rIndex !== -1) {
      unreadNumber = recent[rIndex].unreadNumber;
      recent.splice(rIndex, 1);
    }
    if (shouldUpdateUnread) {
      unreadNumber += 1;
    }
    recent.unshift({
      fid,
      last_message: hash,
      unreadNumber,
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
  const index = recent.findIndex((i) => i.fid === fid);
  if (index !== -1) {
    totalMessage -= recent[index].unreadNumber;
    recent[index].unreadNumber = 0;
  }
  RecentMessageStorage.saveData(currentUserId, recent);
  return {
    ...state,
    totalMessage,
    recent: [...recent],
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

/**
 * 向消息列表头部插入历史消息（不影响 recent / totalMessage）
 * @param state
 * @param payload
 */
function prependHistoryMessages(state: MessageState, payload: any) {
  const { fid, list }: { fid: number; list: MessageRecord[] } = payload;
  const { messages, messageMap, hasMoreHistory } = state;

  const newHashes: string[] = [];

  list.forEach((item) => {
    const { hash } = item;
    if (!hash) return;
    // hash 去重：已存在则跳过
    if (messageMap[hash]) return;
    messageMap[hash] = item;
    newHashes.push(hash);
  });

  // 旧消息 prepend 到数组头部，保持时间正序
  if (newHashes.length > 0) {
    const existing = messages[fid] || [];
    messages[fid] = [...newHashes, ...existing];
  }

  hasMoreHistory[fid] = list.length >= HISTORY_PAGE_SIZE;

  return {
    ...state,
    messages: { ...messages },
    messageMap: { ...messageMap },
    hasMoreHistory: { ...hasMoreHistory },
  };
}
