/**
 * 为插件窗口提供 Rubick 宿主能力，并兼容使用 uTools 全局对象的插件。
 * 插件数据仍由 Rubick 管理，未实现的 uTools 接口不会自动补齐。
 */
const { ipcRenderer, shell } = require('electron');
const { BrowserWindow, nativeTheme, screen, app, getCurrentWebContents } = require('@electron/remote');
const os = require('os');
const path = require('path');

const appPath = app.getPath('userData');

const baseDir = path.join(appPath, './rubick-plugins-new');

const ipcSendSync = (type, data) => {
  const returnValue = ipcRenderer.sendSync('msg-trigger', {
    type,
    data,
  });
  if (returnValue instanceof Error) throw returnValue;
  return returnValue;
};

const ipcSend = (type, data) => {
  ipcRenderer.send('msg-trigger', {
    type,
    data,
  });
};

window.rubick = {
  hooks: {},
  __event__: {},
  // 事件
  onPluginEnter(cb) {
    typeof cb === 'function' && (window.rubick.hooks.onPluginEnter = cb);
  },
  onPluginReady(cb) {
    typeof cb === 'function' && (window.rubick.hooks.onPluginReady = cb);
  },
  onPluginOut(cb) {
    typeof cb === 'function' && (window.rubick.hooks.onPluginOut = cb);
  },
  openPlugin(plugin) {
    ipcSendSync('loadPlugin', plugin);
  },
  onShow(cb) {
    typeof cb === 'function' && (window.rubick.hooks.onShow = cb);
  },
  onHide(cb) {
    typeof cb === 'function' && (window.rubick.hooks.onHide = cb);
  },
  // 窗口交互
  hideMainWindow() {
    ipcSendSync('hideMainWindow');
  },
  showMainWindow() {
    ipcSendSync('showMainWindow');
  },
  showOpenDialog(options) {
    return ipcSendSync('showOpenDialog', options);
  },
  showSaveDialog(options) {
    return ipcSendSync('showSaveDialog', options);
  },

  setExpendHeight(height) {
    ipcSendSync('setExpendHeight', height);
  },
  /** 调整插件窗口高度，兼容 uTools 的接口名称。 */
  setExpandHeight(height) {
    // 沿用 Rubick 已有的窗口高度调整逻辑。
    return window.rubick.setExpendHeight(height);
  },
  setSubInput(onChange, placeholder = '', isFocus) {
    typeof onChange === 'function' &&
      (window.rubick.hooks.onSubInputChange = onChange);
    ipcSendSync('setSubInput', {
      placeholder,
      isFocus,
    });
  },
  removeSubInput() {
    delete window.rubick.hooks.onSubInputChange;
    ipcSendSync('removeSubInput');
  },
  setSubInputValue(text) {
    ipcSendSync('setSubInputValue', { text });
  },
  subInputBlur() {
    ipcSendSync('subInputBlur');
  },
  getPath(name) {
    return ipcSendSync('getPath', { name });
  },
  showNotification(body, clickFeatureCode) {
    ipcSend('showNotification', { body, clickFeatureCode });
  },
  copyImage(img) {
    return ipcSendSync('copyImage', { img });
  },
  copyText(text) {
    return ipcSendSync('copyText', { text });
  },
  copyFile: (file) => {
    return ipcSendSync('copyFile', { file });
  },
  db: {
    put: (data) => ipcSendSync('dbPut', { data }),
    get: (id) => ipcSendSync('dbGet', { id }),
    remove: (doc) => ipcSendSync('dbRemove', { doc }),
    bulkDocs: (docs) => ipcSendSync('dbBulkDocs', { docs }),
    allDocs: (key) => ipcSendSync('dbAllDocs', { key }),
    postAttachment: (docId, attachment, type) =>
      ipcSendSync('dbPostAttachment', { docId, attachment, type }),
    getAttachment: (docId) => ipcSendSync('dbGetAttachment', { docId }),
    getAttachmentType: (docId) => ipcSendSync('dbGetAttachmentType', { docId }),
  },
  dbStorage: {
    setItem: (key, value) => {
      const target = { _id: String(key) };
      const result = ipcSendSync('dbGet', { id: target._id });
      result && (target._rev = result._rev);
      target.value = value;
      const res = ipcSendSync('dbPut', { data: target });
      if (res.error) throw new Error(res.message);
    },
    getItem: (key) => {
      const res = ipcSendSync('dbGet', { id: key });
      return res && 'value' in res ? res.value : null;
    },
    removeItem: (key) => {
      const res = ipcSendSync('dbGet', { id: key });
      res && ipcSendSync('dbRemove', { doc: res });
    },
  },
  isDarkColors() {
    return false;
  },
  getFeatures() {
    return ipcSendSync('getFeatures');
  },
  setFeature(feature) {
    return ipcSendSync('setFeature', { feature });
  },
  screenCapture(cb) {
    typeof cb === 'function' &&
      (window.rubick.hooks.onScreenCapture = ({ data }) => {
        cb(data);
      });
    ipcSendSync('screenCapture');
  },
  removeFeature(code) {
    return ipcSendSync('removeFeature', { code });
  },

  // 系统
  shellOpenExternal(url) {
    shell.openExternal(url);
  },

  isMacOs() {
    return os.type() === 'Darwin';
  },

  isWindows() {
    return os.type() === 'Windows_NT';
  },

  isLinux() {
    return os.type() === 'Linux';
  },

  shellOpenPath(path) {
    shell.openPath(path);
  },

  getLocalId: () => ipcSendSync('getLocalId'),

  removePlugin() {
    ipcSend('removePlugin');
  },

  shellShowItemInFolder: (path) => {
    ipcSend('shellShowItemInFolder', { path });
  },

  redirect: (label, payload) => {
    // todo
  },

  shellBeep: () => {
    ipcSend('shellBeep');
  },

  getFileIcon: (path) => {
    return ipcSendSync('getFileIcon', { path });
  },

  getCopyedFiles: () => {
    return ipcSendSync('getCopyFiles');
  },

  simulateKeyboardTap: (key, ...modifier) => {
    ipcSend('simulateKeyboardTap', { key, modifier });
  },

  getCursorScreenPoint: () => {
    return screen.getCursorScreenPoint();
  },

  getDisplayNearestPoint: (point) => {
    return screen.getDisplayNearestPoint(point);
  },

  outPlugin: () => {
    return ipcSend('removePlugin');
  },

  createBrowserWindow: (url, options, callback) => {
    const winUrl = path.resolve(baseDir, 'node_modules', options.name);
    const winIndex = `file://${path.join(winUrl, './', url || '')}`;
    const preloadPath = path.join(
      winUrl,
      './',
      options.webPreferences.preload || ''
    );
    let win = new BrowserWindow({
      useContentSize: true,
      resizable: true,
      title: '拉比克',
      show: false,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c28' : '#fff',
      ...options,
      webPreferences: {
        webSecurity: false,
        backgroundThrottling: false,
        contextIsolation: false,
        webviewTag: true,
        nodeIntegration: true,
        spellcheck: false,
        partition: null,
        ...(options.webPreferences || {}),
        preload: preloadPath,
      },
    });
    win.loadURL(winIndex);

    win.on('closed', () => {
      win = undefined;
    });
    win.once('ready-to-show', () => {
      win.show();
    });
    win.webContents.on('dom-ready', () => {
      callback && callback();
    });
    return win;
  },
};

// Use a separate facade where uTools differs from the Rubick API.
const compatibilityHook = (name) => (callback) => {
  if (typeof callback === 'function') window.rubick.hooks[name] = callback;
};
const createUtoolsChild = (url, options, callback) => {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  const id = ipcSendSync('createUtoolsBrowserWindow', { url, options });
  if (!id) return window.rubick.createBrowserWindow(url, options || {}, callback);
  const win = BrowserWindow.fromId(id);
  if (win && typeof callback === 'function') win.webContents.once('dom-ready', callback);
  return win;
};
const dbRequest = (method, data) => ipcRenderer.invoke('utools:db', { method, data });
const pickScreenColor = async (callback) => {
  if (typeof callback !== 'function' || typeof window.EyeDropper !== 'function') return;
  const color = await new window.EyeDropper().open().catch(() => null);
  if (color) {
    const hex = color.sRGBHex;
    callback({ hex, rgb: hex.slice(1).match(/../g).map((part) => parseInt(part, 16)) });
  }
};
// Only ordinary navigation is supported; this is not the uBrowser automation engine.
const externalBrowser = () => {
  let url;
  const chain = {
    goto(value) { url = value; return chain; },
    show() { return chain; },
    async run() {
      if (!ipcSendSync('utoolsOpenWebPage', { url })) throw new Error('仅支持打开 HTTP 或 HTTPS 网页');
      return [];
    },
  };
  return chain;
};
window.utools = {
  ...window.rubick,
  db: {
    ...window.rubick.db,
    promises: {
      get: (id) => dbRequest('dbGet', { id }),
      put: (data) => dbRequest('dbPut', { data }),
      remove: (doc) => dbRequest('dbRemove', { doc }),
      bulkDocs: (docs) => dbRequest('dbBulkDocs', { docs }),
      allDocs: (key) => dbRequest('dbAllDocs', { key }),
      postAttachment: (docId, attachment, type) => dbRequest('dbPostAttachment', { docId, attachment, type }),
      getAttachment: (docId) => dbRequest('dbGetAttachment', { docId }),
      getAttachmentType: (docId) => dbRequest('dbGetAttachmentType', { docId }),
    },
    replicateStateFromCloud: () => false,
  },
  getUser: () => null,
  fetchUserServerTemporaryToken: async () => { throw new Error('Rubick 不提供 uTools 账号服务'); },
  allAiModels: async () => [],
  ai: async () => { throw new Error('Rubick 不提供 uTools AI 服务'); },
  get ubrowser() { return externalBrowser(); },
  getIdleUBrowsers: () => [],
  isMacOS: window.rubick.isMacOs,
  isDarkColors: () => window.rubick.theme === 'dark' || nativeTheme.shouldUseDarkColors,
  isDev: () => false,
  getAppVersion: () => ipcSendSync('utoolsApiVersion') || app.getVersion(),
  getPath: (name) => ipcSendSync('utoolsGetPath', { name }),
  getFileIcon: (path) => ipcSendSync('utoolsGetFileIcon', { path }),
  getFeatures: (codes) => ipcSendSync('utoolsGetFeatures', { codes }),
  screenColorPick: pickScreenColor,
  startDrag: (file) => ipcSend('utoolsStartDrag', { file }),
  hideMainWindowPasteText: (text) => ipcSendSync('utoolsHideMainWindowPasteText', { text }),
  redirect: (label, payload) => ipcSendSync('utoolsRedirect', { label, payload }),
  sendToParent: (channel, ...args) => ipcSendSync('utoolsSendToParent', { channel, args }),
  getAppName: () => app.getName(),
  getNativeId: window.rubick.getLocalId,
  getWindowType: () => ipcSendSync('utoolsWindowType'),
  setExpendHeight: (height) => ipcSendSync('setUtoolsExpandHeight', height),
  setExpandHeight: (height) => ipcSendSync('setUtoolsExpandHeight', height),
  setSubInput(callback, placeholder = '', focus = true) {
    window.rubick.setSubInput(callback, placeholder, focus);
    if (focus) ipcSendSync('subInputFocus');
  },
  subInputFocus: () => ipcSendSync('subInputFocus'),
  outPlugin: (kill = false) => ipcSend('utoolsOutPlugin', { kill }),
  onPluginDetach: compatibilityHook('onPluginDetach'),
  // Registration is safe for plugins that use these as optional hooks. uTools sync and suggestions are not emulated.
  onDbPull: compatibilityHook('onDbPull'),
  onMainPush: compatibilityHook('onMainPush'),
  createBrowserWindow: createUtoolsChild,
  findInPage: (text, options) => getCurrentWebContents().findInPage(text, options),
  stopFindInPage: (action = 'clearSelection') => getCurrentWebContents().stopFindInPage(action),
};
