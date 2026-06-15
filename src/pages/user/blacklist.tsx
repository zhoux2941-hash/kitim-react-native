import React from 'react';
import { View, Text, Image, StyleSheet, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useDispatch, useSelector } from 'react-redux';
import { Portal, Toast } from '@ant-design/react-native';
import color from '@/components/library/style';
import { rpx } from '@/utils/screen';
import { UserState, UnblockUserAction } from '@/store/reducer/user';

const BlacklistManage: React.FC<{}> = () => {
  const dispatch = useDispatch();
  const blacklist = useSelector((state: { user: UserState }) => state.user.blacklist);
  const blacklistMap = useSelector((state: { user: UserState }) => state.user.blacklistMap);

  const handleUnblock = async (fid: number) => {
    const key = Toast.loading('处理中...');
    const res: any = await dispatch(UnblockUserAction(fid));
    Portal.remove(key);
    if (res.success) {
      Toast.success('已取消拉黑', 1);
    } else {
      Toast.fail(res.errmsg || '操作失败', 1);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={color.fill_body} />
      {blacklist.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>暂无黑名单用户</Text>
        </View>
      )}
      {blacklist.length > 0 && (
        <View style={styles.list}>
          {blacklist.map((fid) => {
            const user = blacklistMap[fid];
            if (!user) {
              return null;
            }
            return (
              <View style={styles.item} key={fid}>
                <Image source={{ uri: user.avatar }} style={styles.avatar} />
                <View style={styles.content}>
                  <Text style={styles.name}>{user.nickname}</Text>
                </View>
                <TouchableOpacity style={styles.unblockButton} onPress={() => handleUnblock(fid)}>
                  <Text style={styles.unblockText}>取消拉黑</Text>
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
  empty: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: rpx(14),
    color: color.color_text_disabled,
  },
  list: {
    backgroundColor: color.color_text_base_inverse,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: rpx(15),
    borderBottomColor: color.borderLightColor,
    borderBottomWidth: 0.5,
  },
  avatar: {
    width: rpx(42),
    height: rpx(42),
    borderRadius: rpx(4),
    marginRight: rpx(12),
  },
  content: {
    flex: 1,
  },
  name: {
    fontSize: rpx(16),
    color: color.color_text_paragraph,
  },
  unblockButton: {
    paddingTop: rpx(6),
    paddingBottom: rpx(6),
    paddingLeft: rpx(12),
    paddingRight: rpx(12),
    borderRadius: rpx(4),
    borderWidth: 0.5,
    borderColor: color.borderColor,
  },
  unblockText: {
    fontSize: rpx(13),
    color: color.color_text_paragraph,
  },
});

export default BlacklistManage;
