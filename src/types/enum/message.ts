export enum ENUM_MESSAGE_DIST_TYPE {
  PRIVATE = 1,
  GROUP = 2,
}

export enum ENUM_MESSAGE_CONTENT_TYPE {
  TEXT = 'text',
  AUDIO = 'audio',
  IMAGE = 'image',
  VIDEO = 'video',
}

// socket通信内容类型
export enum ENUM_SOCKET_MESSAGE_TYPE {
  PRIVATE_CHAT = 1000,
  GROUP_CHAT,
  MESSAGE_STATUS_CONFIRM, // 消息发送状态确认
  MESSAGE_READ_RECEIPT, // 对方已读回执（服务器 → 发送方）
}

// 消息生命周期状态，单条消息的唯一真相
// 出站(is_owner=1): SENDING → SENT → READ（或 FAILED）
// 入站(is_owner=0): RECEIVED(未读) / READ(已读)
export enum ENUM_MESSAGE_STATUS {
  SENDING = 0, // 本地乐观，待服务器确认
  SENT = 1, // 服务器已收下（UI 显示「已送达」）
  RECEIVED = 2, // 对方设备已收到 / 入站：我已收到但未读
  READ = 3, // 对方已读 / 入站：我已读
  FAILED = 4, // 发送失败
}

// 消息发送成功与否的状态
export enum ENUM_MESSAGE_RESPONSE_STATUS {
  SUCCESS = 1000,
  ERROR,
  INVALID_PARAMS,
  USER_NOT_EXIST,
  NOT_FRIEND_OF_OTHER, // 自己不是对方好友
  NOT_FRIEND_OF_MINE, // 对方不是自己好友
  NOT_IN_GROUP,
}
