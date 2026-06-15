import React from 'react';
import { Text, StyleProp, TextStyle, StyleSheet } from 'react-native';
import color from '@/components/library/style';

interface Props {
  text: string;
  keyword: string;
  caseSensitive?: boolean; // 精确模式传 true（区分大小写）
  style?: StyleProp<TextStyle>;
  highlightStyle?: StyleProp<TextStyle>;
  numberOfLines?: number;
}

interface Segment {
  text: string;
  match: boolean;
}

// 用 indexOf 循环切片（不使用正则，免去特殊字符转义），返回命中/未命中的文本片段
function splitSegments(text: string, keyword: string, caseSensitive: boolean): Segment[] {
  if (!keyword) {
    return [{ text, match: false }];
  }
  const haystack = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? keyword : keyword.toLowerCase();
  const segments: Segment[] = [];
  let from = 0;
  let idx = haystack.indexOf(needle, from);
  while (idx !== -1) {
    if (idx > from) {
      segments.push({ text: text.slice(from, idx), match: false });
    }
    segments.push({ text: text.slice(idx, idx + needle.length), match: true });
    from = idx + needle.length;
    idx = haystack.indexOf(needle, from);
  }
  if (from < text.length) {
    segments.push({ text: text.slice(from), match: false });
  }
  return segments;
}

const HighlightText: React.FC<Props> = (props) => {
  const { text, keyword, caseSensitive = false, style, highlightStyle, numberOfLines } = props;
  const segments = splitSegments(text, keyword, caseSensitive);

  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {segments.map((seg, index) =>
        seg.match ? (
          <Text key={index} style={[styles.highlight, highlightStyle]}>
            {seg.text}
          </Text>
        ) : (
          seg.text
        ),
      )}
    </Text>
  );
};

const styles = StyleSheet.create({
  highlight: {
    color: color.color_link,
  },
});

export default HighlightText;
