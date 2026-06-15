import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, StatusBar, Text, Image, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TouchableWithoutFeedback } from 'react-native-gesture-handler';
import Icon from 'react-native-vector-icons/Ionicons';
import { useSelector } from 'react-redux';
import SearchBar from '@/components/ui/SearchBar';
import color from '@/components/library/style';
import { rpx } from '@/utils/screen';
import { formatTime } from '@/utils';
import { searchMessages, SearchResult, SearchMode } from '@/utils/search';
import MessageStorage, { Message } from '@/storage/message';
import { UserState } from '@/store/reducer/user';
import { Friend } from '@/types/interface/user';
import MODULES from '@/router/MODULES';

const ResultItem = React.memo(
  ({ item, friendMap, onPress }: { item: SearchResult; friendMap: Record<number, Friend>; onPress: (fid: number) => void }) => {
    const { message, highlight } = item;
    const friend = friendMap[message.fid];
    if (!friend) return null;

    return (
      <TouchableWithoutFeedback onPress={() => onPress(message.fid)}>
        <View style={styles.resultItem}>
          <Image source={{ uri: friend.avatar }} style={styles.avatar} />
          <View style={styles.resultContent}>
            <Text style={styles.friendName}>{friend.remark || friend.nickname}</Text>
            <Text numberOfLines={2} style={styles.messageText}>
              {highlight.map((seg, i) => (
                <Text key={i} style={seg.highlighted ? styles.highlighted : undefined}>
                  {seg.text}
                </Text>
              ))}
            </Text>
          </View>
          <Text style={styles.time}>{formatTime(message.create_time)}</Text>
        </View>
      </TouchableWithoutFeedback>
    );
  },
);

const MessageSearch: React.FC<{}> = () => {
  const navigation = useNavigation();
  const [keyword, setKeyword] = useState('');
  const [mode, setMode] = useState<SearchMode>('exact');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const allMessagesRef = useRef<Message[]>([]);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentUser = useSelector((state: { user: UserState }) => state.user.currentUser);
  const friendMap = useSelector((state: { user: UserState }) => state.user.friendMap);

  // Load all messages from Realm on mount
  useEffect(() => {
    (async () => {
      if (!currentUser?.id) return;
      const messages = await MessageStorage.getAllMessages(currentUser.id);
      allMessagesRef.current = messages.map((m: any) => ({ ...m }));
    })();
  }, [currentUser]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const doSearch = useCallback(
    (text: string, searchMode: SearchMode) => {
      if (!text.trim()) {
        setResults([]);
        setTotalCount(0);
        return;
      }
      setSearching(true);
      // Use requestAnimationFrame to avoid blocking UI during search
      requestAnimationFrame(() => {
        const found = searchMessages(allMessagesRef.current, text, searchMode);
        setResults(found);
        setTotalCount(found.length);
        setSearching(false);
      });
    },
    [],
  );

  const handleSearch = useCallback(
    (text: string) => {
      setKeyword(text);
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (!text.trim()) {
        setResults([]);
        setTotalCount(0);
        return;
      }
      debounceTimerRef.current = setTimeout(() => {
        doSearch(text, mode);
      }, 300);
    },
    [mode, doSearch],
  );

  const handleModeChange = useCallback(
    (newMode: SearchMode) => {
      setMode(newMode);
      if (keyword.trim()) {
        doSearch(keyword, newMode);
      }
    },
    [keyword, doSearch],
  );

  const handleClear = useCallback(() => {
    setKeyword('');
    setResults([]);
    setTotalCount(0);
  }, []);

  const navigateToChat = useCallback(
    (fid: number) => {
      const friend = friendMap[fid];
      if (friend) {
        navigation.navigate(MODULES.Chat, { id: fid, title: friend.remark || friend.nickname });
      }
    },
    [friendMap, navigation],
  );

  const renderItem = useCallback(
    ({ item }: { item: SearchResult }) => <ResultItem item={item} friendMap={friendMap} onPress={navigateToChat} />,
    [friendMap, navigateToChat],
  );

  const keyExtractor = useCallback((item: SearchResult) => item.message.hash, []);

  const renderHeader = () => {
    if (totalCount > 0) {
      return (
        <Text style={styles.resultCount}>
          找到 {totalCount} 条相关消息{totalCount >= 500 ? '（显示前 500 条）' : ''}
        </Text>
      );
    }
    return null;
  };

  const renderEmpty = () => {
    if (!keyword.trim() || searching) return null;
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>未找到相关消息</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={color.fill_body} />
      {/* Search header */}
      <View style={styles.searchWrap}>
        <TouchableOpacity style={styles.back} onPress={() => navigation.goBack()}>
          <Icon name="chevron-back" size={28} color={color.color_text_paragraph} />
        </TouchableOpacity>
        <SearchBar
          placeholder="搜索消息内容"
          style={styles.searchBar}
          theme="light"
          autoFocus
          value={keyword}
          onChangeText={handleSearch}
          showClear
          onClear={handleClear}
        />
      </View>

      {/* Mode toggle */}
      <View style={styles.modeToggle}>
        <TouchableOpacity
          style={[styles.modeButton, mode === 'exact' && styles.modeButtonActive]}
          onPress={() => handleModeChange('exact')}
        >
          <Text style={[styles.modeText, mode === 'exact' && styles.modeTextActive]}>精确搜索</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeButton, mode === 'fuzzy' && styles.modeButtonActive]}
          onPress={() => handleModeChange('fuzzy')}
        >
          <Text style={[styles.modeText, mode === 'fuzzy' && styles.modeTextActive]}>模糊搜索</Text>
        </TouchableOpacity>
      </View>

      {/* Loading indicator */}
      {searching && (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={color.brand_primary} />
        </View>
      )}

      {/* Results list */}
      <FlatList
        data={results}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        initialNumToRender={20}
        windowSize={5}
        maxToRenderPerBatch={20}
        removeClippedSubviews={true}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        keyboardShouldPersistTaps="handled"
      />

      {/* Placeholder when no keyword entered */}
      {!keyword.trim() && !searching && (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderText}>搜索消息内容</Text>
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
    justifyContent: 'center',
  },
  searchBar: {
    flex: 1,
  },
  modeToggle: {
    flexDirection: 'row',
    paddingLeft: rpx(15),
    paddingRight: rpx(15),
    marginTop: rpx(10),
    marginBottom: rpx(5),
  },
  modeButton: {
    paddingTop: rpx(4),
    paddingBottom: rpx(4),
    paddingLeft: rpx(12),
    paddingRight: rpx(12),
    borderRadius: rpx(12),
    backgroundColor: 'rgb(242, 242, 242)',
    marginRight: rpx(8),
  },
  modeButtonActive: {
    backgroundColor: color.brand_primary,
  },
  modeText: {
    fontSize: rpx(12),
    color: color.color_text_caption,
  },
  modeTextActive: {
    color: color.color_text_base_inverse,
  },
  resultCount: {
    fontSize: rpx(12),
    color: color.color_text_disabled,
    padding: rpx(15),
    paddingBottom: rpx(8),
  },
  resultItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: rpx(15),
    paddingRight: rpx(15),
    paddingTop: rpx(10),
    paddingBottom: rpx(10),
    backgroundColor: color.color_text_base_inverse,
  },
  avatar: {
    width: rpx(42),
    height: rpx(42),
    marginRight: rpx(12),
    borderRadius: rpx(4),
  },
  resultContent: {
    flex: 1,
    justifyContent: 'center',
  },
  friendName: {
    fontSize: rpx(14),
    color: color.color_text_paragraph,
    fontWeight: '600',
    lineHeight: rpx(22),
  },
  messageText: {
    fontSize: rpx(13),
    color: color.color_text_disabled,
    lineHeight: rpx(20),
  },
  highlighted: {
    color: color.red,
    fontWeight: '600',
    backgroundColor: 'rgba(204, 102, 0, 0.08)',
  },
  time: {
    color: color.color_text_disabled,
    marginLeft: rpx(13),
    fontSize: rpx(11),
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.borderLightColor,
    marginLeft: rpx(69),
  },
  empty: {
    height: rpx(160),
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: rpx(14),
    color: color.lightGray,
  },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    fontSize: rpx(14),
    color: color.color_text_disabled,
  },
  loadingWrap: {
    padding: rpx(20),
    alignItems: 'center',
  },
});

export default MessageSearch;
