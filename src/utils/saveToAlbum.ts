import { Platform, PermissionsAndroid } from 'react-native';
import CameraRoll from '@react-native-community/cameraroll';

export async function saveToAlbum(uri: string): Promise<boolean> {
  try {
    if (Platform.OS === 'android' && Platform.Version <= 28) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
        {
          title: '相册访问',
          message: '需要权限以保存图片',
          buttonPositive: '确定',
        }
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        return false;
      }
    }

    await CameraRoll.save(uri, { type: 'photo' });
    return true;
  } catch (error) {
    console.warn('saveToAlbum error:', error);
    return false;
  }
}
