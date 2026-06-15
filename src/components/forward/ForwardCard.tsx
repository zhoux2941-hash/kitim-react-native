import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ENUM_MESSAGE_CONTENT_TYPE } from '@/types/enum/message';
import { ForwardPayload } from '@/types/interface/forward';
import { rpx } from '@/utils/screen';
import color from '@/components/library/style';

interface ForwardCardProps {
  payload: ForwardPayload;
  isOwner: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  [ENUM_MESSAGE_CONTENT_TYPE.IMAGE]: '[图片]',
  [ENUM_MESSAGE_CONTENT_TYPE.AUDIO]: '[语音]',
  [ENUM_MESSAGE_CONTENT_TYPE.VIDEO]: '[视频]',
  [ENUM_MESSAGE_CONTENT_TYPE.FORWARD]: '[聊天记录]',
};

const ForwardCard: React.FC<ForwardCardProps> = ({ payload, isOwner }) => {
  const isText = payload.source_content_type === ENUM_MESSAGE_CONTENT_TYPE.TEXT;
  const displayContent = isText
    ? payload.source_content
    : TYPE_LABELS[payload.source_content_type] || '[消息]';

  return (
    <View style={[styles.card, isOwner ? styles.cardOwner : styles.cardOther]}>
      {/* 左侧蓝色竖线 */}
      <View style={[styles.accentBar, isOwner ? styles.accentBarOwner : styles.accentBarOther]} />
      {/* 卡片内容区 */}
      <View style={styles.body}>
        {/* 来源名称 */}
        <Text
          style={[styles.sourceName, isOwner ? styles.sourceNameOwner : styles.sourceNameOther]}
          numberOfLines={1}
        >
          {payload.source_name}
        </Text>
        {/* 分隔线 */}
        <View style={styles.divider} />
        {/* 原始内容 */}
        <Text
          selectable
          style={[styles.content, isOwner ? styles.contentOwner : styles.contentOther]}
          numberOfLines={4}
        >
          {displayContent}
        </Text>
        {/* 底注 */}
        <View style={styles.footer}>
          <View style={styles.footerDivider} />
          <Text style={[styles.footerText, isOwner ? styles.footerTextOwner : styles.footerTextOther]}>
            聊天记录
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    maxWidth: rpx(260),
    borderRadius: rpx(4),
    overflow: 'hidden',
  },
  cardOwner: {
    backgroundColor: 'rgba(18, 183, 245, 0.12)',
  },
  cardOther: {
    backgroundColor: '#f7f7f7',
  },
  accentBar: {
    width: rpx(3),
  },
  accentBarOwner: {
    backgroundColor: 'rgb(18, 183, 245)',
  },
  accentBarOther: {
    backgroundColor: color.brand_primary,
  },
  body: {
    flex: 1,
    paddingLeft: rpx(10),
    paddingRight: rpx(12),
    paddingTop: rpx(8),
    paddingBottom: rpx(6),
  },
  sourceName: {
    fontSize: rpx(13),
    lineHeight: rpx(18),
    marginBottom: rpx(4),
  },
  sourceNameOwner: {
    color: 'rgba(255,255,255,0.7)',
  },
  sourceNameOther: {
    color: color.color_text_secondary,
  },
  divider: {
    height: 0.5,
    backgroundColor: 'rgba(0,0,0,0.06)',
    marginBottom: rpx(6),
  },
  content: {
    fontSize: rpx(15),
    lineHeight: rpx(21),
  },
  contentOwner: {
    color: color.color_text_base_inverse,
  },
  contentOther: {
    color: color.color_text_paragraph,
  },
  footer: {
    marginTop: rpx(8),
  },
  footerDivider: {
    height: 0.5,
    backgroundColor: 'rgba(0,0,0,0.06)',
    marginBottom: rpx(4),
  },
  footerText: {
    fontSize: rpx(11),
    lineHeight: rpx(15),
  },
  footerTextOwner: {
    color: 'rgba(255,255,255,0.5)',
  },
  footerTextOther: {
    color: color.color_text_disabled,
  },
});

export default ForwardCard;
