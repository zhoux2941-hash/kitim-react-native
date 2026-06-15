# 消息已读状态协议 (Read-Status Protocol)

本文件描述客户端（KitIM RN）已实现的已读状态逻辑，以及**后端必须提供的接口与 socket 事件契约**。服务端代码不在本仓库，请据此实现。

## 读已读粒度
客户端不持久化服务端消息 `id`（Realm `Message` 表无 `id` 列），因此已读以**会话级**（按好友 `fid`）上报与同步，而非按单条消息 `id`。

---

## 1. REST：上报会话已读（回执）
客户端在进入会话（~800ms 去抖后）以及会话打开期间收到对方新消息时调用。

- **方法/路径**：`PUT /message/read`
- **鉴权**：沿用现有 `x-access-token` 请求头（见 `src/utils/request.ts`）
- **请求体**：
  ```json
  { "fid": 123 }
  ```
  `fid` = 当前会话好友的用户 ID。语义：将「`fid` 发给当前登录用户」的全部消息标记为已读。
- **响应（即回执）**：成功返回 `{ "errno": 200, "errmsg": "", "data": {} }`（与 `GetUserUnreadMessage` 使用的 `errno` 约定一致）。HTTP 2xx 的 JSON 响应即为客户端所需的「确认回执」。
- **幂等**：重复上报同一会话必须安全（再次返回 200，不产生副作用）。

> 客户端对该响应不做分支处理：本地已先行置零，离线/失败时静默忽略，下次启动通过 `GET /user/unreadMessage` 重新对账。

---

## 2. Socket：跨设备已读同步 `READ_SYNC`
用于「跨设备登录时已读状态实时同步」。

- **message_type**：`1003`（`ENUM_SOCKET_MESSAGE_TYPE.READ_SYNC`，见 `src/types/enum/message.ts`）
- **下发信封**（沿用现有 `SOCKET_RESPONSE` 结构，推送到用户的 socket 频道）：
  ```json
  {
    "message_type": 1003,
    "message": { "fid": 123, "read_time": 1718000000000 }
  }
  ```
  `read_time` 可选。
- **触发时机**：服务端在记录某次会话已读（即上面第 1 步）之后，向**该用户的其他在线设备**推送，使它们清零对应会话未读。
- **幂等要求**：客户端处理是幂等的（`applyRemoteRead` 对已读会话为空操作）。即便服务端也把 `READ_SYNC` 回发给发起设备也安全，但建议仅发送给**其他**设备以减少冗余。

---

## 3. 既有接口（保持不变）
- `PUT /message/status`，请求体 `{ ids: number[], columns: { is_received?: 0|1, is_read?: 0|1 } }`：仍用于消息「已接收」（`is_received`）回执。本已读特性**不**经由该接口（改用会话级 `/message/read`）。

---

## 客户端行为摘要（已实现）
1. 进入会话**立即**设置 `currentChatUserId`，抑制当前会话未读增长（`src/pages/chat/chat.tsx`）。
2. **~800ms 去抖**后：本地未读置零 + 本地消息 `is_read=1`（`MessageStorage.markConversationRead`）+ 调用 `PUT /message/read`（`src/store/reducer/message.ts` 的 `resetChatUnreadNumber`）。
3. 会话打开期间收到**对方**新消息 → 去抖后再次上报已读。
4. 收到 `READ_SYNC` → 本地置零该会话未读（`applyRemoteRead`，不再回报服务端）。
5. 未读计数下限为 0（`Math.max(0, …)`），保证精确不为负。

## 边界与约束
- `READ_SYNC` 建议只发其他设备；若回发来源设备，客户端幂等处理，无副作用。
- 离线时 `PUT /message/read` 失败被静默忽略；启动时 `GET /user/unreadMessage` 负责重新对账，确保未读数最终精确。
- Realm `Message` 新增可选列 `is_read`，`schemaVersion` 由 11 升至 12（增量字段，历史消息默认未读直至被标记）。
