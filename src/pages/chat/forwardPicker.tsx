import React, { useState } from 'react';
import { View, Image, Text, StyleSheet, StatusBar, ScrollView } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TouchableWithoutFeedback } from 'react-native-gesture-handler';
import { useSelector } from 'react-redux';
import { Toast } from '@ant-design/react-native';
import color from '@/components/library/style';
import ModalLayer from '@/components/library/modal/modal';
import { UserState } from '@/store/reducer/user';
import { Friend, User } from '@/types/interface/user';
import { ForwardEnvelope } from '@/utils/message';
import Chat from '@/socket/chat';
import MODULES from '@/router/MODULES';
import { rpx } from '@/utils/screen';

const ForwardPicker: React.FC<{}> = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { params = {} }: any = route;
  const payload: ForwardEnvelope | undefined = params.payload;

  const friendMap = useSelector((state: { user: UserState }) => state.user.friendMap);
  const friendList = useSelector((state: { user: UserState }) => state.user.friendList);
  const currentUser = useSelector((state: { user: UserState }) => state.user.currentUser);

  const [target, setTarget] = useState<Friend | null>(null);

  const onSelect = (friend: Friend) => {
    if (!payload) {
      return;
    }
    setTarget(friend);
  };

  const onConfirm = () => {
    if (!payload || !target) {
      return;
    }
    Chat.forwardMessage(payload, {
      userInfo: currentUser as User,
      friendInfo: target,
      isGroup: false,
    });
    setTarget(null);
    Toast.info('已转发');
    navigation.goBack();
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF" />
      <ScrollView style={styles.main}>
        {friendList.map((group) => (
          <View key={group.key}>
            <View style={styles.key}>
              <Text>{group.key}</Text>
            </View>
            <View style={styles.card}>
              {group.list.map((fid, index) => {
                const friend = friendMap[fid];
                if (!friend) {
                  return null;
                }
                return (
                  <TouchableWithoutFeedback key={fid} onPress={() => onSelect(friend)}>
                    <View style={styles.listItem}>
                      <View style={styles.avatar}>
                        <Image source={{ uri: friend.avatar }} style={styles.avatarImage} />
                      </View>
                      <View style={[styles.userName, index === 0 && styles.firstUserName]}>
                        <Text style={styles.userNameText}>{friend.remark || friend.nickname}</Text>
                      </View>
                    </View>
                  </TouchableWithoutFeedback>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      <ModalLayer
        visible={!!target}
        title="转发"
        content={`转发给 ${target ? target.remark || target.nickname : ''}？`}
        align="center"
        onClose={() => setTarget(null)}
        onConfirm={onConfirm}
      />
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
  card: {
    backgroundColor: color.color_text_base_inverse,
    borderTopColor: color.borderLightColor,
    borderTopWidth: 1,
    borderBottomColor: color.borderLightColor,
    borderBottomWidth: 1,
  },
  key: {
    height: 40,
    justifyContent: 'center',
    paddingLeft: 15,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 15,
  },
  userName: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopColor: color.borderLightColor,
    borderTopWidth: 1,
    height: '100%',
    paddingRight: 15,
  },
  firstUserName: {
    borderTopWidth: 0,
  },
  userNameText: {
    fontSize: 15,
  },
  avatar: {
    paddingTop: 8,
    paddingBottom: 8,
    marginRight: 12,
  },
  avatarImage: {
    width: 42,
    height: 42,
    borderRadius: 4,
  },
});

export default ForwardPicker;
