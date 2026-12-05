import { computed, reactive, toRefs, ref } from 'vue';
import { nativeImage, ipcRenderer, shell } from 'electron';
import appSearch from '@/core/app-search';
import { PluginHandler } from '@/core';
import path from 'path';
import { promises as fs } from 'fs';
import { localTargetCategory } from '@/common/utils/launcherCategories';
import commonConst from '@/common/utils/commonConst';
import { exec } from 'child_process';
import searchManager from './search';
import optionsManager from './options';
import { createAppCatalogRefresher } from './appCatalogRefresh';
import {
  PLUGIN_INSTALL_DIR as baseDir,
  PLUGIN_HISTORY,
} from '@/common/constans/renderer';
import { message } from 'ant-design-vue';

const createPluginManager = (): any => {
  const pluginInstance = new PluginHandler({
    baseDir,
  });

  const state: any = reactive({
    plugins: [],
    localPlugins: [],
    currentPlugin: {},
    pluginLoading: false,
    pluginHistory: [],
  });

  const systemApps = ref<any[]>([]);
  const localStartApps = ref<any[]>([]);
  const appList = computed(() => {
    const local = localStartApps.value;
    const paths = new Set(local.map((item) => item.desc));
    return [...systemApps.value.filter((item) => !paths.has(item.desc)), ...local];
  });
  const refreshApps = createAppCatalogRefresher<any>(
    () => appSearch(nativeImage),
    (apps) => { systemApps.value = apps; },
    (error) => console.warn('Could not load the app catalog:', error)
  );

  const initPlugins = () => {
    initPluginHistory();
    initLocalStartPlugin();
    void refreshApps();
  };

  const initPluginHistory = () => {
    const result = window.rubick.db.get(PLUGIN_HISTORY) || {};
    if (result && result.data) {
      state.pluginHistory = result.data;
    }
  };

  const localStartEntry = (plugin) => {
    const target = typeof plugin.desc === 'string' && path.isAbsolute(plugin.desc) ? plugin.desc : '';
    const entry = reactive({
      ...plugin,
      localStartPath: target,
      resultCategory: localTargetCategory(target, process.platform),
    });
    if (target) {
      void fs.stat(target).then((info) => {
        entry.resultCategory = localTargetCategory(target, process.platform, info);
      }).catch(() => undefined);
    }
    return entry;
  };

  const initLocalStartPlugin = () => {
    const result = ipcRenderer.sendSync('msg-trigger', {
      type: 'dbGet',
      data: { id: 'rubick-local-start-app' },
    });
    if (result && result.value) {
      localStartApps.value = result.value.map(localStartEntry);
    }
  };

  window.removeLocalStartPlugin = ({ plugin }) => {
    localStartApps.value = localStartApps.value.filter((app) => app.desc !== plugin.desc);
  };

  window.addLocalStartPlugin = ({ plugin }) => {
    localStartApps.value = [
      ...localStartApps.value.filter((app) => app.desc !== plugin.desc),
      localStartEntry(plugin),
    ];
  };

  let launchRevision = 0;
  const openPlugin = async (plugin, option) => {
    if (plugin.pluginType === 'ui' || plugin.pluginType === 'system') {
      const revision = ++launchRevision;
      const isExternal = plugin.source === 'utools';
      const isCenter = plugin.name === 'rubick-system-feature';
      if (!isExternal && !isCenter) await pluginInstance.upgrade(plugin.name);
      if (revision !== launchRevision) return;
      try {
        window.rubick.openPlugin(JSON.parse(JSON.stringify({
          ...plugin,
          ext: plugin.ext || { code: plugin.feature.code, type: 'text', payload: null },
        })));
      } catch (error) {
        message.error(error.message || String(error));
        return;
      }
      if (isCenter) return;
    }
    if (plugin.pluginType === 'app') {
      try {
        if (plugin.localStartPath) {
          const error = await shell.openPath(plugin.localStartPath);
          if (error) return message.error(error);
        } else {
          exec(plugin.action);
        }
      } catch (e) {
        return message.error(e.message || String(e));
      }
    }
    changePluginHistory({
      ...plugin,
      ...option,
      originName: plugin.name,
    });
  };

  const changePluginHistory = (plugin) => {
    const unpin = state.pluginHistory.filter((plugin) => !plugin.pin);
    const pin = state.pluginHistory.filter((plugin) => plugin.pin);
    const isPin = state.pluginHistory.find((p) => p.name === plugin.name)?.pin;
    if (isPin) {
      pin.forEach((p, index) => {
        if (p.name === plugin.name) {
          plugin = pin.splice(index, 1)[0];
        }
      });
      pin.unshift(plugin);
    } else {
      unpin.forEach((p, index) => {
        if (p.name === plugin.name) {
          unpin.splice(index, 1);
        }
      });
      unpin.unshift(plugin);
    }
    if (state.pluginHistory.length > 8) {
      unpin.pop();
    }
    state.pluginHistory = [...pin, ...unpin];
    const result = window.rubick.db.get(PLUGIN_HISTORY) || {};
    window.rubick.db.put({
      _id: PLUGIN_HISTORY,
      _rev: result._rev,
      data: JSON.parse(JSON.stringify(state.pluginHistory)),
    });
  };

  const setPluginHistory = (plugins) => {
    state.pluginHistory = plugins;
    const unpin = state.pluginHistory.filter((plugin) => !plugin.pin);
    const pin = state.pluginHistory.filter((plugin) => plugin.pin);
    state.pluginHistory = [...pin, ...unpin];
    const result = window.rubick.db.get(PLUGIN_HISTORY) || {};
    window.rubick.db.put({
      _id: PLUGIN_HISTORY,
      _rev: result._rev,
      data: JSON.parse(JSON.stringify(state.pluginHistory)),
    });
  };

  const { searchValue, onSearch, setSearchValue, placeholder } =
    searchManager();
  const {
    options,
    resultsCurrent,
    searchFocus,
    setOptionsRef,
    clipboardFile,
    clipboardText,
    setClipboardText,
    clearClipboard,
    readClipboardContent,
  } = optionsManager({
    searchValue,
    appList,
    openPlugin,
    currentPlugin: toRefs(state).currentPlugin,
  });
  // plugin operation
  const getPluginInfo = async ({ pluginName, pluginPath }) => {
    const pluginInfo = await pluginInstance.getAdapterInfo(
      pluginName,
      pluginPath
    );
    return {
      ...pluginInfo,
      icon: pluginInfo.logo,
      indexPath: commonConst.dev()
        ? 'http://localhost:8081/#/'
        : `file://${path.join(pluginPath, '../', pluginInfo.main)}`,
    };
  };

  const changeSelect = (select) => {
    state.currentPlugin = select;
  };

  const addPlugin = (plugin: any) => {
    state.plugins.unshift(plugin);
  };

  const removePlugin = (plugin: any) => {
    // todo
  };

  window.updatePlugin = ({ currentPlugin }: any) => {
    state.currentPlugin = currentPlugin;
  };

  window.setCurrentPlugin = ({ currentPlugin }) => {
    state.currentPlugin = currentPlugin;
    state.pluginLoading = true;
    clearClipboard();
    setSearchValue('');
    window.removeSubInput();
    document.getElementById('search')?.focus();
  };

  window.initRubick = () => {
    launchRevision += 1;
    state.currentPlugin = {};
    state.pluginLoading = false;
    setSearchValue('');
    setOptionsRef([]);
    window.setSubInput({ placeholder: '' });
  };

  window.pluginLoaded = () => {
    state.pluginLoading = false;
  };

  window.pluginLoadFailed = () => {
    message.error('无法打开此插件，请检查插件文件和兼容性。');
    ipcRenderer.send('msg-trigger', { type: 'removePlugin' });
  };

  window.searchFocus = (args, strict) => {
    ipcRenderer.send('msg-trigger', {
      type: 'removePlugin',
    });
    window.initRubick();
    searchFocus(args, strict);
  };

  return {
    ...toRefs(state),
    initPlugins,
    refreshApps,
    addPlugin,
    removePlugin,
    onSearch,
    getPluginInfo,
    openPlugin,
    changeSelect,
    options,
    resultsCurrent,
    searchValue,
    placeholder,
    searchFocus,
    setSearchValue,
    clipboardFile,
    clipboardText,
    setClipboardText,
    clearClipboard,
    readClipboardContent,
    setPluginHistory,
    changePluginHistory,
  };
};

export default createPluginManager;
