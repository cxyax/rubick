<template>
  <div id="components-layout" ref="launcherSurface" @pointerdown="onPointerDown">
    <Search
      :currentPlugin="currentPlugin"
      @changeCurrent="changeIndex"
      @onSearch="onSearch"
      @openMenu="openMenu"
      :searchValue="searchValue"
      :placeholder="placeholder"
      :pluginLoading="pluginLoading"
      :mode="mode"
      :result-count="results.length"
      :current-select="currentSelect"
      :clipboardFile="clipboardFile || []"
      :clipboard-text="clipboardText"
      :clipboard-editing="clipboardEditing"
      @choosePlugin="choosePlugin"
      @launcher-show="onLauncherShow"
      @launcher-hide="onLauncherHide"
      @clearClipboard="clearClipboard"
      @readClipboardContent="readClipboardContent"
      @editClipboardText="clipboardEditing ? closeClipboardEditor() : clipboardEditing = true"
      @quickLaunch="launchQuickFeature"
    />
    <ClipboardEditor
      v-if="clipboardEditing"
      :text="clipboardText"
      @cancel="closeClipboardEditor"
      @save="saveClipboardText"
    />
    <Result
      v-else
      :items="results"
      :show-categories="showCategories"
      :category="category"
      :results-ready="resultsCurrent"
      @select-category="selectCategory"
      :is-history="isHistory"
      :plugin-history="pluginHistory"
      :history-logos="historyLogos"
      :mode="mode"
      :columns="columns"
      :search-value="searchValue"
      :current-select="currentSelect"
      @setPluginHistory="setPluginHistory"
      @choosePlugin="choosePlugin"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, watch, ref, shallowRef, toRaw } from 'vue';
import { ipcRenderer } from 'electron';
import Result from './components/result.vue';
import Search from './components/search.vue';
import ClipboardEditor from './components/clipboard-editor.vue';
import getWindowHeight, {
  getLauncherColumns,
  LAUNCHER_RESULT_LIMIT,
  LauncherMode,
} from '@/common/utils/getWindowHeight';
import createPluginManager from './plugins-manager';
import pluginClickEvent from './plugins-manager/pluginClickEvent';
import { quickLaunchCommand } from '@/common/utils/quickLaunch';
import useDrag from '../common/utils/dragWindow';
import { getGlobal } from '@electron/remote';
import { message } from 'ant-design-vue';
import { launcherConfig, refreshLauncherConfig } from './confOp';
import { createLauncherMotion } from './launcherMotion';
import { HiddenSearchMemory } from '@/common/utils/launcherMemory';
import type { SearchCategory } from '@/common/utils/launcherCategories';

const { onPointerDown } = useDrag();
const launcherSurface = ref<HTMLElement | null>(null);
onMounted(() => {
  if (launcherSurface.value) window.rubick.animateLauncher = createLauncherMotion(launcherSurface.value);
});
onUnmounted(() => { delete window.rubick.animateLauncher; });
const remote = window.require('@electron/remote');

const {
  initPlugins,
  refreshApps,
  getPluginInfo,
  options,
  resultsCurrent,
  onSearch,
  searchValue,
  openPlugin,
  currentPlugin,
  placeholder,
  pluginLoading,
  searchFocus,
  clipboardFile,
  clipboardText,
  setClipboardText,
  setSearchValue,
  clearClipboard,
  readClipboardContent,
  pluginHistory,
  setPluginHistory,
  changePluginHistory,
} = createPluginManager();

initPlugins();

const currentSelect = ref(0);
const menuPluginInfo: any = ref({});

const mode = computed<LauncherMode>(() =>
  launcherConfig.value.perf.common.launcherMode === 'list' ? 'list' : 'icons'
);
const width = ref(window.innerWidth);
const columns = computed(() => getLauncherColumns(width.value, mode.value));
const onResize = () => (width.value = window.innerWidth);
const historyLogos = shallowRef(new Map<string, string | undefined>());
const refreshHistoryLogos = () => {
  const installed = getGlobal('LOCAL_PLUGINS').getLocalPlugins();
  historyLogos.value = new Map(installed.map(({ name, logo }) => [name, logo]));
};
onMounted(() => {
  refreshHistoryLogos();
  window.addEventListener('resize', onResize);
  window.addEventListener('focus', refreshHistoryLogos);
});
onUnmounted(() => {
  window.removeEventListener('resize', onResize);
  window.removeEventListener('focus', refreshHistoryLogos);
});

const clipboardEditing = ref(false);
const closeClipboardEditor = () => {
  clipboardEditing.value = false;
  nextTick(() => document.getElementById('search')?.focus());
};
const saveClipboardText = (text: string) => {
  setClipboardText(text);
  closeClipboardEditor();
};
watch(clipboardEditing, (open) => ipcRenderer.send('launcher:clipboard-editing', open), { flush: 'sync' });

const isHistory = computed(() =>
  !options.value.length && !searchValue.value && !clipboardFile.value.length && !clipboardText.value &&
  launcherConfig.value.perf.common.history
);
const activePlugin = computed(() => currentPlugin.value.name);
const isPlainSearch = () =>
  !activePlugin.value &&
  !pluginLoading.value &&
  !clipboardEditing.value &&
  !clipboardText.value &&
  !clipboardFile.value.length;
const showCategories = computed(
  () => isPlainSearch() && !!searchValue.value.trim()
);
const category = ref<SearchCategory>('all');
watch(
  showCategories,
  (show) => {
    if (!show) category.value = 'all';
  },
  { flush: 'sync' }
);
const selectCategory = (next: SearchCategory) => {
  category.value = next;
  document.getElementById('search')?.focus();
};
const results = computed(() => {
  if (activePlugin.value || pluginLoading.value || clipboardEditing.value) return [];
  const items = isHistory.value ? pluginHistory.value : options.value;
  const visible =
    showCategories.value && category.value !== 'all'
      ? items.filter((item) => item.resultCategory === category.value)
      : items;
  return visible.slice(0, LAUNCHER_RESULT_LIMIT);
});

watch(activePlugin, (name) => {
  if (name) {
    clipboardEditing.value = false;
    return;
  }
  refreshLauncherConfig();
  refreshHistoryLogos();
});

getPluginInfo({
  pluginName: 'feature',
  // eslint-disable-next-line no-undef
  pluginPath: `${__static}/feature/package.json`,
}).then((res) => {
  menuPluginInfo.value = res;
  remote.getGlobal('LOCAL_PLUGINS').addPlugin(res);
});

watch([results, mode], () => (currentSelect.value = 0));
watch(
  [() => results.value.length, mode, columns, activePlugin, clipboardEditing, showCategories],
  () => {
    if (activePlugin.value) return;
    const height = clipboardEditing.value
      ? 254
      : getWindowHeight(
          results.value.length,
          mode.value,
          columns.value,
          showCategories.value
        );
    window.rubick.setExpendHeight(height);
  },
  { immediate: true }
);

const changeIndex = (step: number) => {
  const len = results.value.length;
  if (len) currentSelect.value = (currentSelect.value + step + len) % len;
};

const openMenu = (ext = { code: 'finder' }) => {
  if (!menuPluginInfo.value.features?.length) return;
  openPlugin({
    ...toRaw(menuPluginInfo.value),
    feature: menuPluginInfo.value.features[0],
    cmd: '管理中心',
    ext,
  });
};

window.rubick.openMenu = openMenu;

const launchQuickFeature = (name: string, code: string) => {
  const plugin = getGlobal('LOCAL_PLUGINS').getLocalPlugins().find((entry) => entry.name === name);
  const feature = plugin?.features?.find((item) => item.code === code);
  const command = quickLaunchCommand(feature, process.platform);
  if (!command) return;
  pluginClickEvent({
    plugin,
    fe: feature,
    cmd: command,
    ext: { code, type: 'text', payload: null },
    openPlugin,
    option: { name: feature.explain || command, icon: plugin.logo, desc: feature.explain },
  });
};

const choosePlugin = (index = currentSelect.value) => {
  const item = results.value[index];
  if (!item) return;
  if (!isHistory.value) {
    // A keystroke during the search debounce must not open an old match.
    if (resultsCurrent.value) item.click();
    return;
  }
  if (item.pluginType === 'app') {
    openPlugin(item, item);
    return;
  }
  const localPlugins = getGlobal('LOCAL_PLUGINS').getLocalPlugins();
  const name = item.originName || item.name;
  const installed = localPlugins.find((plugin) => plugin.name === name);
  if (!installed || (item.feature?.code && !installed.features?.some((feature) => feature.code === item.feature.code))) {
    setPluginHistory(pluginHistory.value.filter((entry) =>
      (entry.originName || entry.name) !== name || (installed && entry.feature?.code !== item.feature?.code)
    ).map(toRaw));
    return message.warning(launcherConfig.value.perf.common.lang === 'en-US'
      ? 'This command is no longer available.' : '此指令已关闭或移除。');
  }
  changePluginHistory(item);
  window.rubick.openPlugin(JSON.parse(JSON.stringify({
    ...item,
    ...installed,
    ext: {
      code: item.feature?.code,
      type: item.cmd?.type || 'text',
      payload: null,
    },
  })));
};

const hiddenSearch = new HiddenSearchMemory();
let hiddenCategory: SearchCategory = 'all';
onUnmounted(() => hiddenSearch.clear());

const onLauncherShow = () => {
  void refreshApps();
  const saved = hiddenSearch.take(launcherConfig.value.perf.common);
  if (saved && isPlainSearch() && !searchValue.value) {
    setSearchValue(saved);
    category.value = hiddenCategory;
    return;
  }
  searchFocus();
};
const onLauncherHide = () => {
  hiddenCategory = category.value;
  hiddenSearch.remember(
    isPlainSearch() ? searchValue.value : '',
    launcherConfig.value.perf.common
  );
  clipboardEditing.value = false;
  clearClipboard();
  setSearchValue('');
};
</script>

<style lang="less">
@import './assets/var.less';
html, body.launcher-shell, #app {
  background: transparent;
}
#components-layout {
  transform-origin: center 30px;
  contain: paint;
  border-radius: 8px;
  height: 100vh;
  overflow: hidden;
  background: var(--color-body-bg);
  ::-webkit-scrollbar {
    width: 0;
  }
}
</style>
