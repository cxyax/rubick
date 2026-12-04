/**
 * 插件管理窗口的宿主接口，负责将插件管理操作转交给 Rubick 主进程。
 * @module market-preload
 */
const remote = require('@electron/remote');
const { ipcRenderer } = require('electron');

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

window.market = {
  getLocalPlugins() {
    return remote.getGlobal('LOCAL_PLUGINS').getLocalPlugins();
  },
  /** 从本机 uTools 导入插件并返回逐项结果。 */
  importFromUtools() {
    // 通过现有插件管理器执行扫描和导入。
    return remote.getGlobal('LOCAL_PLUGINS').importFromUtools();
  },
  downloadPlugin(plugin) {
    return remote.getGlobal('LOCAL_PLUGINS').downloadPlugin(plugin);
  },
  deletePlugin(plugin) {
    return remote.getGlobal('LOCAL_PLUGINS').deletePlugin(plugin);
  },
  refreshPlugin(plugin) {
    return remote.getGlobal('LOCAL_PLUGINS').refreshPlugin(plugin);
  },
  addLocalStartPlugin(plugin) {
    ipcSend('addLocalStartPlugin', { plugin });
  },
  removeLocalStartPlugin(plugin) {
    ipcSend('removeLocalStartPlugin', { plugin });
  },
  dbDump(target) {
    ipcSend('dbDump', { target });
  },

  dbImport(target) {
    ipcSend('dbImport', { target });
  },
};
