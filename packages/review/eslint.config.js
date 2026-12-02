import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';
import rootConfig from '../../eslint.config.js';

// 审校页是随包发布的 React 应用，启用 hooks 规则以拦截条件调用与依赖错误。
export default defineConfig([
  rootConfig,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
]);
