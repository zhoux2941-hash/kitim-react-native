import { Dispatch } from 'redux';
import { IAction } from '@/types/interface/redux';
import { MessageRecord } from '@/types/interface/entity';
import { ENUM_MESSAGE_STATUS } from '@/types/enum/message';
import MessageStorage, { Message } from '@/storage/message';
import RecentMessageStorage from '@/storage/recentMessage';
import { GetUserUnreadMessage, UpdateRemoteMessageStatus } from '@/service';
import { countUnread, deriveStatus, isUnread } from '@/utils/messageStatus';

export interface MessageState {
  totalMessage: number;
  recent: { fid: number; last_message: string; unreadNumber: number }[];
  messageMap: Record<string, MessageRecord>; // {hash, [message]}
  messages: Record<number, string[]>; // {fid: [hash]}
  currentChatUserId: number;
}

const initialState: MessageState = {
  currentChatUserId: 0,
  totalMessage: 0,
  recent: [],
  messageMap: {},
  messages: {},
};

const USER_CHAT_MESSAGE_LIMIT = 50;

export const UPDATE_MESSAGE_LIST = 'MESSAGE/UPDATE_MESSAGE_LIST';
export const MARK_CONVERSATION_READ = 'MESSAGE/MARK_CONVERSATION_READ';
export const UPDATE_MESSAGE_READ = 'MESSAGE/UPDATE_MESSAGE_READ';
export const UPDATE_MESSAGE_SENDING_STATUS = 'MESSAGE/UPDATE_MESSAGE_SENDING_STATUS';
export const UPDATE_CURRENT_CHAT_USER = 'MESSAGE/UPDATE_CURRENT_CHAT_USER';
export const INIT_MESSAGE_STORE = 'MESSAGE/INIT_MESSAGE_STORE';
export const RECLAIM_USER_MESSAGE = 'MESSAGE/RECLAIM_USER_MESSAGE';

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
    const messageMap: MessageState['messageMap'] = {};
    const messages: MessageState['messages'] = {};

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
              create_time: m.create_time,
              status: m.status ?? (m.is_owner ? ENUM_MESSAGE_STATUS.SENT : ENUM_MESSAGE_STATUS.READ),
              is_owner: m.is_owner,
            };
            messageMap[temp.hash] = temp;
            return temp.hash;
          });
        }
      })();
    });
    await Promise.all(pro);

    // 未读数从单一 status 重算（自愈，避免持久化计数与单条状态分叉）
    let totalMessage = 0;
    recent.forEach((r) => {
      r.unreadNumber = countUnread(messageMap, messages[r.fid]);
      totalMessage += r.unreadNumber;
    });

    dispatch({ type: INIT_MESSAGE_STORE, payload: { recent, totalMessage, messageMap, messages } });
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
      // 服务器行(is_received/is_read) → 本地单一 status
      const list: MessageRecord[] = (res.data || []).map((row: any) => ({
        ...row,
        is_owner: row.is_owner ?? 0,
        status: deriveStatus(row),
      }));
      await dispatch({
        type: UPDATE_MESSAGE_LIST,
        payload: { list, currentUserId: user.currentUser.id },
      });
      return { success: true, errmsg: '' };
    }
    return { success: false, offline: true, errmsg: res?.errmsg || '网络错误' };
  };
};

/**
 * 进入会话 / 会话内来新消息时，把该会话入站未读全部置为已读：
 *  - 纯状态更新走 MARK_CONVERSATION_READ
 *  - REST 落库 is_read:1（仅对有服务器 id 的消息）
 *  - 返回这批 ids，由调用方(chat.tsx)经 socket 通知发送方实时「已读」
 */
export const MarkConversationRead = (fid: number) => {
  return async (dispatch: Dispatch, getState: any): Promise<number[]> => {
    const { user, message } = getState();
    const currentUserId = user?.currentUser?.id;
    if (!currentUserId) {
      return [];
    }
    const { messageMap, messages } = message as MessageState;
    const hashes = messages[fid] || [];
    const ids: number[] = [];
    hashes.forEach((hash) => {
      const m = messageMap[hash];
      if (m && isUnread(m) && m.id) {
        ids.push(m.id);
      }
    });

    dispatch({ type: MARK_CONVERSATION_READ, payload: { fid, currentUserId } });

    if (ids.length) {
      await UpdateRemoteMessageStatus(ids, { is_read: 1 });
    }
    return ids;
  };
};

export default (state = initialState, action: IAction) => {
  const { type, payload } = action;
  switch (type) {
    case UPDATE_MESSAGE_LIST:
      return updateMessageList(state, payload);
    case MARK_CONVERSATION_READ:
      return markConversationRead(state, payload);
    case UPDATE_MESSAGE_READ:
      return updateMessageRead(state, payload);
    case UPDATE_MESSAGE_SENDING_STATUS:
      return updateMessageSendingStatus(state, payload);
    case RECLAIM_USER_MESSAGE:
      return reclaimUserMessage(state, payload);
    default: {
      return { ...state, ...payload };
    }
  }
};

/**
 * 处理收到的消息（入站 + 自己发出的乐观消息）
 * 入站统一为未读(RECEIVED)，未读数与角标一律从 status 派生
 */
function updateMessageList(state: MessageState, payload: any) {
  const { list, currentUserId }: { list: MessageRecord[]; currentUserId: number } = payload;

  const { messages, recent, messageMap } = state;
  let { totalMessage } = state;
  const receivedIds: number[] = [];
  const touchedFids = new Set<number>();

  list.forEach((item) => {
    const { hash } = item;
    if (!hash) {
      return;
    }

    const fid = item.is_owner ? item.dist_id : item.user_id;
    const uid = item.is_owner ? item.user_id : item.dist_id;
    touchedFids.add(fid);

    // 仅入站消息回执「我已接收」；出站消息不在此上报
    if (!item.is_owner && item.id) {
      receivedIds.push(item.id);
    }

    // 重复消息：合并更新（如补上 server id），但不回退已读状态
    if (messageMap[hash]) {
      const prev = messageMap[hash];
      messageMap[hash] = {
        ...prev,
        ...item,
        status: prev.status === ENUM_MESSAGE_STATUS.READ ? prev.status : item.status,
      };
      return;
    }
    messageMap[hash] = item;

    // 处理最近联系人：置顶 + 更新 last_message（unreadNumber 稍后统一重算）
    const rIndex = recent.findIndex((i) => i.fid === fid);
    if (rIndex !== -1) {
      recent.splice(rIndex, 1);
    }
    recent.unshift({ fid, last_message: hash, unreadNumber: 0 });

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

  // 受影响会话的未读数从 status 重算，总未读由各会话未读求和
  touchedFids.forEach((fid) => {
    const r = recent.find((i) => i.fid === fid);
    if (r) {
      r.unreadNumber = countUnread(messageMap, messages[fid]);
    }
  });
  totalMessage = recent.reduce((sum, r) => sum + r.unreadNumber, 0);

  // 向服务器回执入站消息已接收
  if (receivedIds.length) {
    UpdateRemoteMessageStatus(receivedIds, { is_received: 1 });
  }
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
 * 进入会话：把该会话所有入站未读消息置为 READ，未读数归零（纯状态更新）
 */
function markConversationRead(state: MessageState, payload: any) {
  const { fid, currentUserId }: { fid: number; currentUserId: number } = payload;
  const { messageMap, messages, recent } = state;
  let { totalMessage } = state;

  const hashes = messages[fid] || [];
  hashes.forEach((hash) => {
    const m = messageMap[hash];
    if (m && isUnread(m)) {
      const updated: MessageRecord = { ...m, status: ENUM_MESSAGE_STATUS.READ };
      messageMap[hash] = updated;
      // 持久化已读，避免重启后又被算作未读
      MessageStorage.saveMessage({ ...updated, fid, uid: currentUserId }, true);
    }
  });

  const index = recent.findIndex((i) => i.fid === fid);
  if (index !== -1) {
    totalMessage -= recent[index].unreadNumber;
    recent[index].unreadNumber = 0;
  }
  RecentMessageStorage.saveData(currentUserId, recent);

  return {
    ...state,
    messageMap: { ...messageMap },
    recent: [...recent],
    totalMessage,
  };
}

/**
 * 收到对方「已读」回执（服务器 → 发送方）：把对应出站消息置为 READ
 * 不带具体 ids/hashes 时，默认该会话全部出站消息已读
 */
function updateMessageRead(state: MessageState, payload: any) {
  const { fid, ids = [], hashes = [] }: { fid: number; ids?: number[]; hashes?: string[] } = payload;
  const { messageMap, messages } = state;
  const idSet = new Set(ids);
  const hashSet = new Set(hashes);
  const markAll = ids.length === 0 && hashes.length === 0;

  const convHashes = messages[fid] || [];
  convHashes.forEach((hash) => {
    const m = messageMap[hash];
    if (!m || !m.is_owner || m.status === ENUM_MESSAGE_STATUS.READ) {
      return;
    }
    if (markAll || hashSet.has(hash) || (m.id !== undefined && idSet.has(m.id))) {
      const updated: MessageRecord = { ...m, status: ENUM_MESSAGE_STATUS.READ };
      messageMap[hash] = updated;
      MessageStorage.saveMessage({ ...updated, fid: m.dist_id, uid: m.user_id }, true);
    }
  });

  return {
    ...state,
    messageMap: { ...messageMap },
  };
}

/**
 * 更新本地出站消息的发送状态（来自 socket 发送确认）
 */
function updateMessageSendingStatus(state: MessageState, payload: any) {
  const { hash, succeeded, id }: { hash: string; succeeded: boolean; id?: number } = payload;
  const { messageMap } = state;
  const m = messageMap[hash];
  if (m) {
    const updated: MessageRecord = {
      ...m,
      status: succeeded ? ENUM_MESSAGE_STATUS.SENT : ENUM_MESSAGE_STATUS.FAILED,
    };
    if (id !== undefined) {
      updated.id = id;
    }
    messageMap[hash] = updated;
    MessageStorage.saveMessage({ ...updated, fid: m.dist_id, uid: m.user_id }, true);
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
