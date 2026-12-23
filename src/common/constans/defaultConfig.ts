/**
 * @module 定义启动器初始偏好及快捷键，已有配置的读取和保存由主进程管理。
 */
import { DEFAULT_DETACH_SHORTCUT } from '../utils/launcherShortcuts';
import { DEFAULT_TIME_LIMIT_SECONDS } from '../utils/launcherMemory';

export default {
  version: 7,
  perf: {
    custom: {
      theme: 'SPRING',
      primaryColor: '#ff4ea4',
      errorColor: '#ed6d46',
      warningColor: '#e5a84b',
      successColor: '#c0d695',
      infoColor: '#aa8eeB',
      logo: `file://${__static}/logo.png`,
      placeholder: '你好，Rubick！请输入插件关键词',
      username: 'Rubick',
    },
    shortCut: {
      showAndHidden: 'Option+R',
      separate: DEFAULT_DETACH_SHORTCUT,
      quit: 'Shift+Escape',
      capture: 'Ctrl+Shift+A',
    },
    common: {
      start: true,
      hideOnBlur: true,
      autoPast: false,
      clipboardAutoPasteSeconds: DEFAULT_TIME_LIMIT_SECONDS,
      rememberSearchInput: true,
      searchInputMemorySeconds: DEFAULT_TIME_LIMIT_SECONDS,
      darkMode: false,
      guide: false,
      history: true,
      launcherMode: 'icons',
      launcherSpringDrag: true,
      lang: 'zh-CN',
    },
    local: {
      search: true,
    },
  },
  global: [],
};
