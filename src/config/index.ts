import dev from './dev';
import prod from './prod';

type EnvType = 'local' | 'development' | 'production';
const env: EnvType = (process.env.NODE_ENV as EnvType) || 'local';

const configMap = {
  local: {},
  development: dev,
  production: prod,
};

const defaults = {
  baseUrl: 'http://10.12.164.123:8360/api',
  // 图片/媒体资源服务地址，用于将相对路径补全为完整 URL
  mediaBaseUrl: 'http://10.12.164.123:8360',
  ws: {
    host: 'http://10.12.164.123:8360',
    namespace: 'chat',
  },
};

const config: any = {
  ...defaults,
  ...(configMap[env] || {}),
};

export default config;
