import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  ScrollView,
  Text,
  Image,
  StyleSheet,
  StatusBar,
  TextInput,
  Keyboard,
  KeyboardEvent,
  TouchableOpacity,
  Modal,
  Pressable,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/AntDesign';
import FeatherIcon from 'react-native-vector-icons/Feather';
import color from '@/components/library/style';
import { rpx } from '@/utils/screen';
import { useDispatch, useSelector } from 'react-redux';
import {
  MessageState,
  RESET_CHAT_UNREAD_NUMBER,
  UPDATE_CURRENT_CHAT_USER,
  RECLAIM_USER_MESSAGE,
} from '@/store/reducer/message';
import { UserState } from '@/store/reducer/user';
import Chat from '@/socket/chat';
import { User } from '@/types/interface/user';
import { MessageRecord } from '@/types/interface/entity';

const QUOTE_FALLBACK_TEXT = '消息不可用';

/**
 * 引用块 —— 在回复消息气泡内展示原消息摘要
 */
const QuoteBlock: React.FC<{
  message: MessageRecord;
  isOwner: boolean;
  currentUser: User | null;
  friendInfo: any;
  fid: number;
  messageMap: Record<string, MessageRecord>;
}> = ({ message, isOwner, currentUser, friendInfo, fid, messageMap }) => {
  const senderName = useMemo(() => {
    if (message.quote_user_id === currentUser?.id) {
      return currentUser.nickname;
    }
    if (message.quote_user_id === fid) {
      return friendInfo?.remark || friendInfo?.nickname || '未知';
    }
    return '未知';
  }, [message.quote_user_id, currentUser, friendInfo, fid]);

  // 优先实时查找 messageMap，降级到快照，最后兜底
  const quotedMessage = message.quote_hash ? messageMap[message.quote_hash] : null;
  const displayContent = quotedMessage?.content || message.quote_content || QUOTE_FALLBACK_TEXT;

  return (
    <View style={[styles.quoteBlock, isOwner ? styles.quoteBlockMine : null]}>
      <View style={[styles.quoteBar, isOwner ? styles.quoteBarMine : null]} />
      <View style={styles.quoteBody}>
        <Text style={[styles.quoteName, isOwner ? styles.quoteNameMine : null]} numberOfLines={1}>
          {senderName}
        </Text>
        <Text style={[styles.quoteText, isOwner ? styles.quoteTextMine : null]} numberOfLines={2}>
          {displayContent}
        </Text>
      </View>
    </View>
  );
};

const ChatPage: React.FC<{}> = () => {
  const $scroll = useRef<ScrollView | null>(null);
  const scrollOffset = useRef<number>(0);
  const keyboardHeight = useRef<number>(0);
  const [messageText, setMessageText] = useState('');
  const [inputHeight, setInputHeight] = useState(0);
  const [loaded, setLoaded] = useState(false);

  // 引用回复状态
  const [replyTarget, setReplyTarget] = useState<MessageRecord | null>(null);
  const [actionSheetVisible, setActionSheetVisible] = useState(false);
  const [actionSheetMessage, setActionSheetMessage] = useState<MessageRecord | null>(null);

  const dispatch = useDispatch();
  const statusBarHeight = StatusBar.currentHeight || 0;
  const navigation = useNavigation();
  const route = useRoute();
  const { params = {} }: any = route;
  const { id, title } = params;
  const fid = Number.isNaN(id) ? 0 : +id;

  const friendMap = useSelector((state: { user: UserState }) => state.user.friendMap);
  const currentUser = useSelector((state: { user: UserState }) => state.user.currentUser);
  const messageMap = useSelector((state: { message: MessageState }) => state.message.messageMap);
  const messages = useSelector((state: { message: MessageState }) => state.message.messages);

  const friendInfo = friendMap[fid];
  const list = messages[fid] || [];

  // console.log(list, messageMap, currentUser, friendInfo);

  useEffect(() => {
    title &&
      navigation.setOptions({
        title: title,
      });
    // 重置未读消息
    dispatch({ type: RESET_CHAT_UNREAD_NUMBER, payload: { fid, currentUserId: currentUser?.id } });
    // 设置当前用户为在聊用户
    dispatch({ type: UPDATE_CURRENT_CHAT_USER, payload: { currentChatUserId: fid } });

    Keyboard.addListener('keyboardDidShow', handleKeyboardShow);
    Keyboard.addListener('keyboardDidHide', handleKeyboardHide);
    setLoaded(true);

    return () => {
      dispatch({ type: UPDATE_CURRENT_CHAT_USER, payload: { currentChatUserId: 0 } });
      dispatch({ type: RECLAIM_USER_MESSAGE, payload: { fid } });

      Keyboard.removeListener('keyboardDidShow', handleKeyboardShow);
      Keyboard.removeListener('keyboardDidHide', handleKeyboardHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // 页面滚动到底部
    $scroll.current?.scrollToEnd({ animated: loaded });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.length]);

  // 键盘弹出处理
  const handleKeyboardShow = (e: KeyboardEvent) => {
    const { endCoordinates } = e;
    const { height } = endCoordinates;
    keyboardHeight.current = height;
    $scroll.current?.scrollTo({
      y: height + scrollOffset.current + statusBarHeight,
      animated: true,
    });
  };

  // 键盘收起处理
  const handleKeyboardHide = () => {
    $scroll.current?.scrollTo({
      y: scrollOffset.current - keyboardHeight.current - statusBarHeight,
      animated: true,
    });
  };

  // 长按消息 → 弹出操作菜单
  const handleLongPress = (message: MessageRecord) => {
    setActionSheetMessage(message);
    setActionSheetVisible(true);
  };

  // 操作菜单中选择"回复"
  const handleReply = () => {
    if (actionSheetMessage) {
      setReplyTarget(actionSheetMessage);
    }
    setActionSheetVisible(false);
    setActionSheetMessage(null);
  };

  // 关闭操作菜单
  const handleCloseActionSheet = () => {
    setActionSheetVisible(false);
    setActionSheetMessage(null);
  };

  // 取消回复
  const cancelReply = () => {
    setReplyTarget(null);
  };

  const sendMessage = () => {
    const text = messageText.trim();
    if (!text) {
      return false;
    }

    const quote = replyTarget
      ? {
          hash: replyTarget.hash,
          content: replyTarget.content,
          user_id: replyTarget.user_id,
        }
      : undefined;

    Chat.sendMessage(text, {
      userInfo: currentUser as User,
      friendInfo,
      isGroup: false,
      quote,
    });
    setMessageText('');
    setInputHeight(0);
    setReplyTarget(null);
  };

  // 解析发送者名称
  const getSenderName = (message: MessageRecord) => {
    if (message.is_owner) {
      return currentUser?.nickname || '我';
    }
    return friendInfo?.remark || friendInfo?.nickname || '未知';
  };

  return (
    <View style={styles.main}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF" />
      <ScrollView
        ref={$scroll}
        style={styles.chatBody}
        keyboardShouldPersistTaps="always"
        onScroll={(event) => (scrollOffset.current = event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
      >
        {list.map((hash, index) => {
          const message = messageMap[hash];
          if (!message) {
            return null;
          }
          const { is_owner } = message;

          return (
            <View
              style={[
                styles.chatItem,
                is_owner ? styles.chatMine : styles.chatFriend,
                index === 0 && styles.chatFirstItem,
              ]}
              key={hash}
            >
              <View style={[styles.chatAvatar, is_owner ? styles.chatMineAvatar : false]}>
                <Image
                  source={{ uri: is_owner ? currentUser?.avatar : friendInfo.avatar }}
                  style={styles.chatAvatarImage}
                />
              </View>
              <View style={[styles.chatTextWrap, is_owner ? styles.chatMineTextWrap : false]}>
                <TouchableOpacity activeOpacity={0.7} onLongPress={() => handleLongPress(message)}>
                  <View style={[styles.chatContent, is_owner ? styles.chatMineContent : false]}>
                    {/* 引用块 —— 仅在引用回复消息时渲染 */}
                    {message.quote_hash && (
                      <QuoteBlock
                        message={message}
                        isOwner={!!is_owner}
                        currentUser={currentUser}
                        friendInfo={friendInfo}
                        fid={fid}
                        messageMap={messageMap}
                      />
                    )}
                    <Text
                      selectable={true}
                      style={[styles.chatContentText, is_owner ? styles.chatMineContentText : false]}
                    >
                      {message.content}
                    </Text>
                    <View style={is_owner ? styles.chatMineBubble : styles.chatBubble} />
                  </View>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.chatFooter}>
        {/* 回复指示器 */}
        {replyTarget && (
          <View style={styles.replyIndicator}>
            <View style={styles.replyIndicatorBody}>
              <Text style={styles.replyIndicatorName} numberOfLines={1}>
                回复 {getSenderName(replyTarget)}
              </Text>
              <Text style={styles.replyIndicatorText} numberOfLines={1}>
                {replyTarget.content}
              </Text>
            </View>
            <TouchableOpacity onPress={cancelReply} style={styles.replyIndicatorClose}>
              <Icon name="close" size={rpx(16)} color={color.color_text_disabled} />
            </TouchableOpacity>
          </View>
        )}
        <View style={styles.chatInputRow}>
          <TextInput
            returnKeyType="send"
            autoCapitalize="none"
            textAlignVertical="top"
            style={[styles.input, { height: Math.max(rpx(42), Math.min(rpx(84.3), inputHeight)) }]}
            maxLength={1000}
            multiline={true}
            blurOnSubmit={false}
            enablesReturnKeyAutomatically={true}
            onContentSizeChange={(e) => {
              setInputHeight(e.nativeEvent.contentSize.height);
            }}
            onChangeText={(text) => setMessageText(text)}
            value={messageText}
          />
          <View style={styles.chatToolIcons}>
            <Icon name="meh" size={rpx(23)} color={color.color_text_paragraph} style={styles.icon} />
            {!messageText.trim() && (
              <Icon name="pluscircleo" size={rpx(23)} color={color.color_text_paragraph} style={styles.icon} />
            )}
            {!!messageText.trim() && (
              <FeatherIcon
                onPress={sendMessage}
                name="send"
                size={rpx(25)}
                color={color.color_link}
                style={styles.icon}
              />
            )}
          </View>
        </View>
      </View>

      {/* 长按操作菜单 */}
      <Modal statusBarTranslucent transparent visible={actionSheetVisible} animationType="fade" onRequestClose={handleCloseActionSheet}>
        <Pressable style={styles.actionSheetOverlay} onPress={handleCloseActionSheet}>
          <View style={styles.actionSheet}>
            {actionSheetMessage && (
              <View style={styles.actionSheetPreview}>
                <Text style={styles.actionSheetName}>{getSenderName(actionSheetMessage)}</Text>
                <Text style={styles.actionSheetContent} numberOfLines={3}>
                  {actionSheetMessage.content}
                </Text>
              </View>
            )}
            <TouchableOpacity style={styles.actionSheetItem} onPress={handleReply}>
              <Icon name="message1" size={rpx(18)} color={color.color_text_paragraph} />
              <Text style={styles.actionSheetItemText}>回复</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionSheetItem} onPress={handleCloseActionSheet}>
              <Text style={[styles.actionSheetItemText, styles.actionSheetCancel]}>取消</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  main: {
    flex: 1,
    justifyContent: 'space-between',
    backgroundColor: '#efefef',
  },
  chatBody: {
    flex: 1,
  },
  chatItem: {
    paddingLeft: rpx(15),
    paddingRight: rpx(15),
    marginBottom: rpx(15),
    flexDirection: 'row',
  },
  chatFirstItem: {
    marginTop: rpx(15),
  },
  chatMine: {
    flex: 1,
    position: 'relative',
    flexDirection: 'row-reverse',
    paddingRight: rpx(120),
  },
  chatFriend: {
    flex: 1,
    position: 'relative',
    paddingRight: rpx(120),
  },
  chatAvatar: {
    marginRight: rpx(15),
  },
  chatMineAvatar: {
    marginLeft: rpx(15),
    marginRight: 0,
  },
  chatAvatarImage: {
    width: rpx(42),
    height: rpx(42),
    borderRadius: rpx(4),
  },
  chatTextWrap: {
    alignItems: 'flex-start',
  },
  chatMineTextWrap: {
    alignItems: 'flex-end',
    textAlign: 'right',
  },
  chatNameText: {
    color: color.lightGray,
    fontSize: rpx(13),
  },
  chatContent: {
    position: 'relative',
    lineHeight: rpx(22),
    marginTop: rpx(5),
    padding: rpx(8),
    paddingLeft: rpx(15),
    paddingRight: rpx(15),
    backgroundColor: color.color_text_base_inverse,
    borderRadius: rpx(4),
  },
  chatMineContent: {
    textAlign: 'left',
    backgroundColor: 'rgb(18, 183, 245)',
  },
  chatContentText: {
    color: color.color_text_paragraph,
    fontSize: rpx(16),
  },
  chatMineContentText: {
    color: color.color_text_base_inverse,
  },
  chatBubble: {
    position: 'absolute',
    left: rpx(-10),
    top: rpx(13),
    width: 0,
    height: 0,
    borderWidth: rpx(10),
    borderStyle: 'solid',
    borderLeftColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: color.color_text_base_inverse,
    borderTopColor: color.color_text_base_inverse,
    overflow: 'hidden',
  },
  chatMineBubble: {
    position: 'absolute',
    top: rpx(13),
    right: rpx(-10),
    width: 0,
    height: 0,
    borderWidth: rpx(10),
    borderStyle: 'solid',
    borderRightColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: 'rgb(18, 183, 245)',
    borderTopColor: 'rgb(18, 183, 245)',
    overflow: 'hidden',
  },
  // === 引用块样式 ===
  quoteBlock: {
    flexDirection: 'row',
    marginBottom: rpx(6),
    paddingBottom: rpx(6),
    borderBottomColor: 'rgba(0,0,0,0.08)',
    borderBottomWidth: 0.5,
  },
  quoteBlockMine: {
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  quoteBar: {
    width: rpx(3),
    borderRadius: rpx(2),
    backgroundColor: color.color_link,
    marginRight: rpx(8),
  },
  quoteBarMine: {
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  quoteBody: {
    flex: 1,
  },
  quoteName: {
    fontSize: rpx(12),
    color: color.color_link,
    fontWeight: '600',
    marginBottom: rpx(2),
  },
  quoteNameMine: {
    color: 'rgba(255,255,255,0.85)',
  },
  quoteText: {
    fontSize: rpx(13),
    color: color.color_text_caption,
    lineHeight: rpx(18),
  },
  quoteTextMine: {
    color: 'rgba(255,255,255,0.7)',
  },
  // === 底部输入区 ===
  chatFooter: {
    flexDirection: 'column',
    backgroundColor: '#f6f6f6',
    borderTopColor: color.borderColor,
    borderTopWidth: 0.5,
    padding: rpx(10),
    paddingLeft: rpx(12),
    paddingRight: rpx(12),
  },
  chatInputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  input: {
    flex: 1,
    backgroundColor: color.color_text_base_inverse,
    borderColor: color.borderColor,
    borderWidth: 0.5,
    borderRadius: rpx(5),
    padding: rpx(8),
    paddingTop: rpx(10),
    paddingBottom: rpx(10),
    fontSize: rpx(16),
    lineHeight: rpx(24),
  },
  chatToolIcons: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingBottom: rpx(8),
  },
  icon: {
    marginLeft: rpx(10),
  },
  // === 回复指示器样式 ===
  replyIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.color_text_base_inverse,
    borderRadius: rpx(4),
    padding: rpx(8),
    marginBottom: rpx(8),
    borderLeftColor: color.color_link,
    borderLeftWidth: rpx(3),
  },
  replyIndicatorBody: {
    flex: 1,
  },
  replyIndicatorName: {
    fontSize: rpx(12),
    color: color.color_link,
    fontWeight: '600',
    marginBottom: rpx(2),
  },
  replyIndicatorText: {
    fontSize: rpx(13),
    color: color.color_text_caption,
  },
  replyIndicatorClose: {
    padding: rpx(4),
    marginLeft: rpx(8),
  },
  // === 操作菜单样式 ===
  actionSheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  actionSheet: {
    backgroundColor: color.color_text_base_inverse,
    borderTopLeftRadius: rpx(12),
    borderTopRightRadius: rpx(12),
    paddingBottom: rpx(34),
  },
  actionSheetPreview: {
    padding: rpx(16),
    borderBottomColor: color.borderColor,
    borderBottomWidth: 0.5,
  },
  actionSheetName: {
    fontSize: rpx(13),
    color: color.color_link,
    fontWeight: '600',
    marginBottom: rpx(4),
  },
  actionSheetContent: {
    fontSize: rpx(14),
    color: color.color_text_paragraph,
    lineHeight: rpx(20),
  },
  actionSheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: rpx(14),
    borderTopColor: color.borderLightColor,
    borderTopWidth: 0.5,
  },
  actionSheetItemText: {
    fontSize: rpx(16),
    color: color.color_text_paragraph,
    marginLeft: rpx(8),
  },
  actionSheetCancel: {
    color: color.color_text_disabled,
  },
});

export default ChatPage;
