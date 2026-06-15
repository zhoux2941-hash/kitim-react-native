import React from 'react';
import { View, StyleSheet, StatusBar, Text, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigation } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { Portal, Toast } from '@ant-design/react-native';
import color from '@/components/library/style';
import { rpx } from '@/utils/screen';
import { UserState, UnblockUserThunk } from '@/store/reducer/user';

const BlacklistPage: React.FC<{}> = () => {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const blacklist = useSelector((state: { user: UserState }) => state.user.blacklist);
  const friendMap = useSelector((state: { user: UserState }) => state.user.friendMap);

  const handleUnblock = async (fid: number) => {
    const key = Toast.loading('正在解除黑名单');
    const res: any = await dispatch(UnblockUserThunk(fid));
    Portal.remove(key);
    if (res.success) {
      Toast.success('已解除黑名单', 1);
    } else {
      Toast.fail(res.errmsg || '操作失败', 1);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Icon name="md-chevron-back" size={28} color={color.color_text_paragraph} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>黑名单</Text>
      </View>
      {blacklist.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>暂无黑名单用户</Text>
        </View>
      )}
      {blacklist.length > 0 && (
        <View style={styles.list}>
          {blacklist.map((fid, index) => {
            const friend = friendMap[fid];
            return (
              <View style={[styles.item, index > 0 && styles.itemBorder]} key={fid}>
                <View style={styles.avatar}>
                  <Image source={{ uri: friend?.avatar || '' }} style={styles.avatarImage} />
                </View>
                <View style={styles.content}>
                  <Text style={styles.name}>{friend?.remark || friend?.nickname || `用户${fid}`}</Text>
                </View>
                <TouchableOpacity style={styles.unblockBtn} onPress={() => handleUnblock(fid)}>
                  <Text style={styles.unblockText}>解除</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.fill_body,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.color_text_base_inverse,
    height: rpx(48),
    paddingLeft: rpx(6),
    paddingRight: rpx(15),
  },
  back: {
    width: rpx(40),
    height: '100%',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: rpx(17),
    fontWeight: '600',
    color: color.color_text_paragraph,
  },
  empty: {
    height: rpx(200),
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: rpx(14),
    color: color.color_text_disabled,
  },
  list: {
    marginTop: rpx(15),
    backgroundColor: color.color_text_base_inverse,
    borderTopColor: color.borderLightColor,
    borderTopWidth: 0.5,
    borderBottomColor: color.borderLightColor,
    borderBottomWidth: 0.5,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: rpx(15),
    paddingRight: rpx(15),
    paddingTop: rpx(10),
    paddingBottom: rpx(10),
  },
  itemBorder: {
    borderTopColor: color.borderLightColor,
    borderTopWidth: 0.5,
  },
  avatar: {
    width: rpx(42),
    height: rpx(42),
    marginRight: rpx(12),
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: rpx(4),
  },
  content: {
    flex: 1,
  },
  name: {
    fontSize: rpx(16),
    color: color.color_text_paragraph,
    lineHeight: rpx(22),
  },
  unblockBtn: {
    backgroundColor: color.color_text_base_inverse,
    padding: rpx(10),
    paddingTop: rpx(4),
    paddingBottom: rpx(4),
    borderRadius: rpx(4),
    borderColor: color.color_text_disabled,
    borderWidth: 0.5,
  },
  unblockText: {
    fontSize: rpx(14),
    color: color.lightGray,
    lineHeight: rpx(21),
  },
});

export default BlacklistPage;
