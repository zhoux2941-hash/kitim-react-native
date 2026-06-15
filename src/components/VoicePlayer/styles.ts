import { StyleSheet } from 'react-native';
import { rpx } from '@/utils/screen';

export default StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: rpx(6),
    paddingHorizontal: rpx(10),
    minWidth: rpx(220),
    maxWidth: rpx(280),
  },
  containerMine: {
    flexDirection: 'row-reverse',
  },

  // ---- 播放按钮 ----
  playButton: {
    width: rpx(32),
    height: rpx(32),
    borderRadius: rpx(16),
    backgroundColor: 'rgba(0,0,0,0.06)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: rpx(8),
  },
  playButtonMine: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginRight: 0,
    marginLeft: rpx(8),
  },

  // ---- 波形 ----
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    height: rpx(28),
    marginRight: rpx(6),
  },
  waveBar: {
    width: rpx(2.5),
    borderRadius: rpx(1.25),
    marginHorizontal: rpx(0.8),
  },

  // ---- 进度条 ----
  progressBarContainer: {
    flex: 1,
    height: rpx(20),
    justifyContent: 'center',
    position: 'relative',
    marginHorizontal: rpx(4),
  },
  progressBarTrack: {
    height: rpx(3),
    backgroundColor: 'rgba(0,0,0,0.1)',
    borderRadius: rpx(1.5),
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: rpx(1.5),
  },
  progressBarThumb: {
    position: 'absolute',
    width: rpx(10),
    height: rpx(10),
    borderRadius: rpx(5),
    top: '50%',
    marginTop: rpx(-5),
    marginLeft: rpx(-5),
    // shadow for iOS
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    // elevation for Android
    elevation: 2,
  },

  // ---- 时长 ----
  durationText: {
    fontSize: rpx(11),
    color: 'rgba(0,0,0,0.45)',
    marginLeft: rpx(4),
    minWidth: rpx(30),
    textAlign: 'center',
  },
  durationTextMine: {
    color: 'rgba(255,255,255,0.6)',
    marginLeft: 0,
    marginRight: rpx(4),
  },

  // ---- 听筒/扬声器切换 ----
  audioToggle: {
    width: rpx(28),
    height: rpx(28),
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: rpx(2),
  },

  // ---- 错误状态 ----
  errorText: {
    fontSize: rpx(12),
    color: '#f4333c',
    marginLeft: rpx(6),
  },
  errorTextMine: {
    color: 'rgba(255,255,255,0.7)',
    marginLeft: 0,
    marginRight: rpx(6),
  },
});
