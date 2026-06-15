import React from 'react';
import { View, Image, Text, StyleSheet, StatusBar, Alert } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollView, TouchableWithoutFeedback } from 'react-native-gesture-handler';
import { useSelector } from 'react-redux';
import Header from '@/components/ui/Header';
import color from '@/components/library/style';
import { UserState } from '@/store/reducer/user';
import { Friend } from '@/types/interface/user';
import { ForwardPayload } from '@/types/interface/forward';
import Chat from '@/socket/chat';
import { Toast } from '@ant-design/react-native';
import { rpx } from '@/utils/screen';

const ForwardPicker: React.FC<{}> = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { params = {} }: any = route;
  const forwardPayload = params.forwardPayload as ForwardPayload | undefined;

  const friendMap = useSelector((state: { user: UserState }) => state.user.friendMap);
  const friendList = useSelector((state: { user: UserState }) => state.user.friendList);
  const currentUser = useSelector((state: { user: UserState }) => state.user.currentUser);

  const handleSelectFriend = (friend: Friend) => {
    if (!forwardPayload || !currentUser) {
      return;
    }

    Alert.alert(
      '转发消息',
      `确定转发给 ${friend.remark || friend.nickname}？`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '转发',
          onPress: () => {
            Chat.forwardMessage(forwardPayload, currentUser, friend);
            Toast.success('已转发', 1);
            navigation.goBack();
          },
        },
      ],
    );
  };

  // 收集所有好友（从 friendList 分组中展开）
  const allFriends: Friend[] = [];
  friendList.forEach((group) => {
    group.list.forEach((fid) => {
      const friend = friendMap[fid];
      if (friend) {
        allFriends.push(friend);
      }
    });
  });

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF" />
      <View style={styles.main}>
        <Header title="选择转发联系人" />
        <ScrollView style={styles.scroll}>
          <View style={styles.card}>
            {allFriends.map((friend, index) => (
              <TouchableWithoutFeedback key={friend.fid} onPress={() => handleSelectFriend(friend)}>
                <View style={styles.listItem}>
                  <View style={styles.avatar}>
                    <Image source={{ uri: friend.avatar }} style={styles.avatarImage} />
                  </View>
                  <View style={[styles.nameWrap, index === 0 && styles.firstNameWrap]}>
                    <Text style={styles.nameText}>{friend.remark || friend.nickname}</Text>
                  </View>
                </View>
              </TouchableWithoutFeedback>
            ))}
          </View>
          {allFriends.length === 0 && (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>暂无联系人</Text>
            </View>
          )}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.color_text_base_inverse,
  },
  main: {
    flex: 1,
    backgroundColor: color.fill_body,
  },
  scroll: {
    flex: 1,
  },
  card: {
    backgroundColor: color.color_text_base_inverse,
    borderBottomColor: color.borderLightColor,
    borderBottomWidth: 1,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: rpx(15),
  },
  avatar: {
    paddingTop: rpx(8),
    paddingBottom: rpx(8),
    marginRight: rpx(12),
  },
  avatarImage: {
    width: rpx(42),
    height: rpx(42),
    borderRadius: rpx(4),
  },
  nameWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopColor: color.borderLightColor,
    borderTopWidth: 1,
    height: '100%',
    paddingRight: rpx(15),
  },
  firstNameWrap: {
    borderTopWidth: 0,
  },
  nameText: {
    fontSize: rpx(15),
    color: color.color_text_paragraph,
  },
  empty: {
    paddingTop: rpx(60),
    alignItems: 'center',
  },
  emptyText: {
    fontSize: rpx(14),
    color: color.color_text_disabled,
  },
});

export default ForwardPicker;
