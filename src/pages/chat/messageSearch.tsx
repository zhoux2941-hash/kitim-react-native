import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  FlatList,
  Image,
  ActivityIndicator,
  ListRenderItemInfo,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TouchableOpacity } from 'react-native-gesture-handler';
import Icon from 'react-native-vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import color from '@/components/library/style';
import { rpx } from '@/utils/screen';
import { formatTime } from '@/utils';
import SearchBar from '@/components/ui/SearchBar';
import HighlightText from '@/components/ui/HighlightText';
import MessageStorage, { SearchMessageResult } from '@/storage/message';
import MODULES from '@/router/MODULES';
import { UserState } from '@/store/reducer/user';

const DEBOUNCE_MS = 250;

const MessageSearch: React.FC<{}> = () => {
  const navigation = useNavigation();
  const [keyword, setKeyword] = useState('');
  const [exact, setExact] = useState(false);
  const [results, setResults] = useState<SearchMessageResult[]>([]);
  const [searching, setSearching] = useState(false);

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);

  const currentUser = useSelector((state: { user: UserState }) => state.user.currentUser);
  const friendMap = useSelector((state: { user: UserState }) => state.user.friendMap);
  const uid = currentUser?.id;

  // 关键词/匹配模式变化时，防抖后查询；用请求序号防止异步竞态
  useEffect(() => {
    if (timer.current) {
      clearTimeout(timer.current);
    }
    const kw = keyword.trim();
    if (!uid || !kw) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const id = ++reqId.current;
    timer.current = setTimeout(async () => {
      const data = await MessageStorage.searchMessages(uid, kw, exact);
      // 仅采用最新一次请求的结果
      if (id === reqId.current) {
        setResults(data);
        setSearching(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    };
  }, [keyword, exact, uid]);

  const getName = (fid: number) => {
    const friend = friendMap[fid];
    return friend ? friend.remark || friend.nickname : `用户${fid}`;
  };

  const openChat = (item: SearchMessageResult) => {
    navigation.navigate(MODULES.Chat, { id: item.fid, title: getName(item.fid) });
  };

  const renderItem = ({ item }: ListRenderItemInfo<SearchMessageResult>) => {
    const friend = friendMap[item.fid];
    return (
      <TouchableOpacity style={styles.item} onPress={() => openChat(item)}>
        <Image source={{ uri: friend?.avatar }} style={styles.avatar} />
        <View style={styles.itemBody}>
          <View style={styles.itemHeader}>
            <Text style={styles.name} numberOfLines={1}>
              {getName(item.fid)}
            </Text>
            <Text style={styles.time}>{formatTime(item.create_time)}</Text>
          </View>
          <HighlightText
            text={item.content}
            keyword={keyword.trim()}
            caseSensitive={exact}
            style={styles.content}
            numberOfLines={2}
          />
        </View>
      </TouchableOpacity>
    );
  };

  const kw = keyword.trim();
  const showEmpty = !!kw && !searching && results.length === 0;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={color.fill_body} />
      <View style={styles.searchWrap}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Icon name="md-chevron-back" size={28} color={color.color_text_paragraph} />
        </TouchableOpacity>
        <SearchBar
          placeholder="搜索聊天记录"
          style={styles.searchBar}
          theme="light"
          autoFocus={true}
          onChangeText={setKeyword}
          onSubmitEditing={setKeyword}
        />
      </View>

      <View style={styles.modeRow}>
        <TouchableOpacity style={[styles.modeBtn, !exact && styles.modeBtnActive]} onPress={() => setExact(false)}>
          <Text style={[styles.modeText, !exact && styles.modeTextActive]}>模糊匹配</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.modeBtn, exact && styles.modeBtnActive]} onPress={() => setExact(true)}>
          <Text style={[styles.modeText, exact && styles.modeTextActive]}>精确匹配</Text>
        </TouchableOpacity>
      </View>

      {searching && (
        <View style={styles.statusRow}>
          <ActivityIndicator size="small" color={color.color_link} />
        </View>
      )}

      {!searching && !!kw && results.length > 0 && <Text style={styles.countText}>共 {results.length} 条结果</Text>}

      {showEmpty ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>没有找到相关消息</Text>
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={results}
          renderItem={renderItem}
          keyExtractor={(item) => item.hash}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={15}
          removeClippedSubviews={true}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: color.fill_base,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: rpx(15),
    paddingLeft: rpx(6),
    paddingRight: rpx(15),
    height: rpx(34),
  },
  back: {
    width: rpx(40),
    height: '100%',
  },
  searchBar: {
    flex: 1,
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: rpx(15),
    paddingRight: rpx(15),
    paddingTop: rpx(12),
    paddingBottom: rpx(8),
  },
  modeBtn: {
    paddingTop: rpx(4),
    paddingBottom: rpx(4),
    paddingLeft: rpx(14),
    paddingRight: rpx(14),
    borderRadius: rpx(14),
    backgroundColor: color.fill_grey,
    marginRight: rpx(10),
  },
  modeBtnActive: {
    backgroundColor: color.color_link,
  },
  modeText: {
    fontSize: rpx(13),
    color: color.color_text_caption,
  },
  modeTextActive: {
    color: color.color_text_base_inverse,
  },
  statusRow: {
    padding: rpx(20),
    alignItems: 'center',
  },
  countText: {
    paddingLeft: rpx(15),
    paddingRight: rpx(15),
    paddingBottom: rpx(6),
    fontSize: rpx(12),
    color: color.color_text_disabled,
  },
  empty: {
    paddingTop: rpx(60),
    alignItems: 'center',
  },
  emptyText: {
    fontSize: rpx(14),
    color: color.lightGray,
  },
  list: {
    flex: 1,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: rpx(15),
    paddingRight: rpx(15),
    paddingTop: rpx(10),
    paddingBottom: rpx(10),
    borderBottomColor: color.borderLightColor,
    borderBottomWidth: 0.5,
  },
  avatar: {
    width: rpx(42),
    height: rpx(42),
    borderRadius: rpx(4),
    marginRight: rpx(12),
    backgroundColor: color.borderLightColor,
  },
  itemBody: {
    flex: 1,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  name: {
    flex: 1,
    marginRight: rpx(8),
    fontSize: rpx(15),
    color: color.color_text_paragraph,
    fontWeight: '600',
  },
  time: {
    fontSize: rpx(12),
    color: color.color_text_disabled,
  },
  content: {
    marginTop: rpx(3),
    fontSize: rpx(13),
    lineHeight: rpx(18),
    color: color.color_text_caption,
  },
});

export default MessageSearch;
