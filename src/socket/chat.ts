import { io, Socket } from 'socket.io-client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import md5 from 'md5';
import config from '@/config';
import { ENUM_MESSAGE_CONTENT_TYPE, ENUM_MESSAGE_DIST_TYPE, ENUM_MESSAGE_RESPONSE_STATUS, ENUM_MESSAGE_STATUS, ENUM_SOCKET_MESSAGE_TYPE } from '@/types/enum/message';
import { CHAT_MESSAGE, RESPONSE_MESSAGE, SOCKET_RESPONSE } from '@/types/interface/response';
import { Friend, User } from '@/types/interface/user';
import { Message, MessageRecord } from '@/types/interface/entity';
import Store from '@/store';
import { UPDATE_MESSAGE_SENDING_STATUS, UPDATE_MESSAGE_LIST, UPDATE_MESSAGE_READ } from '@/store/reducer/message';
import { deriveStatus } from '@/utils/messageStatus';
import { CURRENT_USER_KEY } from '@/storage';

const { ws } = config;

class Chat {
  private static instance: Chat;
  private socket!: Socket;
  private userInfo!: User;

  public static getInstance() {
    if (!this.instance) {
      this.instance = new Chat();
    }
    return this.instance;
  }

  public async setup() {
    const userStr = await AsyncStorage.getItem(CURRENT_USER_KEY);
    const user = userStr ? JSON.parse(userStr) : null;
    if (!user) {
      return;
    }
    this.userInfo = user;

    const socket = io(`${ws.host}/${ws.namespace}`, {
      query: {
        token: user.token,
      },
      transports: ['websocket'],
      timeout: 5000,
    });
    socket.on('connect', () => {
      const { id } = socket;
      console.log('ws 已连接', id);
      socket.on(id, (data: SOCKET_RESPONSE) => {
        console.log('ws 收到服务器消息：', data.message_type, data.message);
        switch (data.message_type) {
          case ENUM_SOCKET_MESSAGE_TYPE.PRIVATE_CHAT:
            this.onMessage(data.message as CHAT_MESSAGE);
            break;
          case ENUM_SOCKET_MESSAGE_TYPE.MESSAGE_STATUS_CONFIRM:
            this.onConfirmMessage(data.message as RESPONSE_MESSAGE);
            break;
          case ENUM_SOCKET_MESSAGE_TYPE.MESSAGE_READ_RECEIPT:
            this.onReadReceipt(data.message as RESPONSE_MESSAGE);
            break;
        }
      });
    });
    socket.on('connect_error', (msg: any) => {
      console.log('ws error', msg);
    });

    this.socket = socket;
  }

  /**
   * 接收到好友发来消息
   * @param data { CHAT_MESSAGE } 接收到的好友消息
   */
  public async onMessage(data: CHAT_MESSAGE) {
    const { type, messages } = data;
    if (type === ENUM_MESSAGE_DIST_TYPE.PRIVATE) {
      // 服务器行(is_received/is_read) → 本地单一 status；入站默认未读(RECEIVED)
      const list: MessageRecord[] = messages.map((row: any) => ({
        ...row,
        is_owner: row.is_owner ?? 0,
        status: deriveStatus(row),
      }));
      Store.dispatch({ type: UPDATE_MESSAGE_LIST, payload: { list, currentUserId: this.userInfo.id } });
    }
  }

  /**
   * 发送消息
   * @param content {string} 发送内容
   * @param options.userInfo {User} 发送者信息
   * @param options.friendInfo {User} 接收者信息
   * @param options.is_group {boolean} 是否是群消息
   */
  public async sendMessage(content: string, options: { userInfo: User; friendInfo: Friend; isGroup: boolean }) {
    if (!this.socket) {
      return;
    }
    content = content.trim();
    if (!content) {
      return;
    }

    const { userInfo, friendInfo, isGroup } = options;
    const message: Message = {
      hash: md5(`${userInfo.id}_${friendInfo.fid}_${+new Date()}`),
      user_id: userInfo.id,
      dist_id: friendInfo.fid,
      dist_type: isGroup ? ENUM_MESSAGE_DIST_TYPE.GROUP : ENUM_MESSAGE_DIST_TYPE.PRIVATE,
      content_type: ENUM_MESSAGE_CONTENT_TYPE.TEXT,
      content,
      create_time: +new Date(),
      status: ENUM_MESSAGE_STATUS.SENDING,
    };
    const record: MessageRecord = {
      ...message,
      is_owner: 1,
    };
    this.socket.emit('message', { message });

    Store.dispatch({
      type: UPDATE_MESSAGE_LIST,
      payload: { list: [record], currentUserId: this.userInfo.id },
    });
  }

  /**
   * 消息确认：确认出站消息已被服务器接收，并更新消息 id
   * @param message { RESPONSE_MESSAGE } 服务器返回 { status, data:{ hash, id } }
   */
  public async onConfirmMessage(message: RESPONSE_MESSAGE) {
    const succeeded = message.status === ENUM_MESSAGE_RESPONSE_STATUS.SUCCESS;
    const data = (message.data || {}) as { hash?: string; id?: number };
    if (!data.hash) {
      return;
    }
    Store.dispatch({
      type: UPDATE_MESSAGE_SENDING_STATUS,
      payload: { hash: data.hash, succeeded, id: data.id },
    });
  }

  /**
   * 收到对方「已读」回执（服务器 → 发送方），把对应出站消息置为已读
   * @param message { RESPONSE_MESSAGE } data:{ fid|dist_id, ids?, hashes? }；无 ids/hashes 时整会话置已读
   */
  public async onReadReceipt(message: RESPONSE_MESSAGE) {
    const data = (message.data || {}) as { fid?: number; dist_id?: number; ids?: number[]; hashes?: string[] };
    const fid = data.fid ?? data.dist_id;
    if (!fid) {
      return;
    }
    Store.dispatch({
      type: UPDATE_MESSAGE_READ,
      payload: { fid, ids: data.ids, hashes: data.hashes },
    });
  }

  /**
   * 上报「我已读」给服务器，由服务器转发给发送方
   * @param fid 对话好友 id
   * @param ids 已读消息的服务器 id 列表
   */
  public emitRead(fid: number, ids: number[]) {
    if (!this.socket || !ids.length) {
      return;
    }
    this.socket.emit('read', { dist_id: fid, ids });
  }

  /**
   * 重发失败的消息
   * @param record { MessageRecord } 失败的消息记录
   */
  public resend(record: MessageRecord) {
    if (!this.socket) {
      return;
    }
    const message: Message = {
      hash: record.hash,
      user_id: record.user_id,
      dist_id: record.dist_id,
      dist_type: record.dist_type,
      content_type: record.content_type,
      content: record.content,
      create_time: record.create_time,
      status: ENUM_MESSAGE_STATUS.SENDING,
    };
    this.socket.emit('message', { message });
    Store.dispatch({
      type: UPDATE_MESSAGE_LIST,
      payload: { list: [{ ...record, status: ENUM_MESSAGE_STATUS.SENDING }], currentUserId: this.userInfo.id },
    });
  }
}

export default Chat.getInstance();
