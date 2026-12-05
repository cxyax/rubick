<template>
  <div class="rubick-select">
    <div class="clipboard-tag" v-if="clipboardFile.length">
      <img :src="getIcon()" alt="" />
      <span v-if="clipboardFile[0].name" class="ellipsis">
        {{ clipboardFile[0].name }}
      </span>
      <a-tag v-if="clipboardFile.length > 1">{{ clipboardFile.length }}</a-tag>
    </div>
    <button
      v-else-if="clipboardText && !currentPlugin.name"
      type="button"
      class="clipboard-text-tag"
      :aria-label="labels.editText"
      :title="labels.editText"
      :aria-expanded="clipboardEditing"
      :aria-controls="clipboardEditing ? 'launcher-clipboard-editor' : undefined"
      @click="emit('editClipboardText')"
      @mousedown.stop
    >
      <span class="ellipsis">{{ clipboardPreview }}</span>
      <EditOutlined aria-hidden="true" />
    </button>
    <div
      v-else-if="currentPlugin.name"
      :class="['rubick-tag', { 'center-tag': isCenter }]"
    >
      <img
        :src="
          isCenter
            ? config.perf.custom.logo
            : currentPlugin.logo || config.perf.custom.logo
        "
        alt=""
      />
      <span class="ellipsis active-label">{{ activeLabel }}</span>
      <span v-if="isCenter" class="market-context">{{ labels.market }}</span>
      <button
        type="button"
        class="close-tag"
        :aria-label="labels.close"
        @click="closeTag"
        @mousedown.stop
      >
        <CloseOutlined />
      </button>
    </div>
    <a-input
      id="search"
      ref="mainInput"
      class="main-input"
      :class="{ 'main-input--plugin': currentPlugin.name }"
      :bordered="false"
      :value="searchValue"
      :disabled="clipboardEditing"
      :aria-label="clipboardText ? labels.searchHandlers : labels.search"
      :role="currentPlugin.name ? undefined : 'combobox'"
      :aria-autocomplete="currentPlugin.name ? undefined : 'list'"
      :aria-controls="resultCount ? 'launcher-results' : undefined"
      :aria-expanded="currentPlugin.name ? undefined : !!resultCount"
      :aria-activedescendant="resultCount ? `launcher-result-${currentSelect}` : undefined"
      :placeholder="
        pluginLoading
          ? labels.loading
          : clipboardText ? labels.searchHandlers : placeholder || config.perf.custom.placeholder
      "
      @mousedown.stop
      @input="changeValue"
      @keydown="onKeydown"
      @paste="emit('readClipboardContent', $event)"
    />
    <div class="launcher-actions">
      <button
        type="button"
        class="launcher-button runtime-menu-button"
        aria-haspopup="menu"
        :aria-label="labels.menu"
        :title="labels.menu"
        @click="showMenu"
        @mousedown.stop
      >
        <MoreOutlined />
      </button>
      <button
        type="button"
        class="launcher-button center-button"
        :aria-label="labels.center"
        :title="labels.center"
        @click="emit('openMenu')"
        @mousedown.stop
      >
        <img class="rubick-logo" :src="config.perf.custom.logo" alt="" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineProps, defineEmits, ref } from 'vue';
import { ipcRenderer, MenuItemConstructorOptions } from 'electron';
import { CloseOutlined, EditOutlined, MoreOutlined } from '@ant-design/icons-vue';
import localConfig, { launcherConfig as config, refreshLauncherConfig } from '../confOp';
import { goToFolder } from '../plugins-manager/goToFolder';
import { isFolderPath } from '@/common/utils/folderInput';
import { LAUNCHER_DIGIT_LIMIT } from '@/common/utils/getWindowHeight';
import { getDetachShortcut } from '@/common/utils/launcherShortcuts';
import { quickLaunchCommand } from '@/common/utils/quickLaunch';

const { Menu, getCurrentWindow, getGlobal } = window.require('@electron/remote');
const isMac = window.rubick.isMacOs();
const props = defineProps({
  searchValue: { type: [String, Number], default: '' },
  placeholder: { type: String, default: '' },
  currentPlugin: { type: Object, default: () => ({}) },
  pluginLoading: Boolean,
  mode: { type: String, default: 'icons' },
  resultCount: { type: Number, default: 0 },
  currentSelect: { type: Number, default: 0 },
  clipboardFile: { type: Array, default: () => [] },
  clipboardText: { type: String, default: '' },
  clipboardEditing: Boolean,
});
const emit = defineEmits([
  'onSearch',
  'changeCurrent',
  'openMenu',
  'choosePlugin',
  'launcherShow',
  'launcherHide',
  'readClipboardContent',
  'editClipboardText',
  'clearClipboard',
  'quickLaunch',
]);
const clipboardPreview = computed(() => props.clipboardText.slice(0, 512).trim().replace(/\s+/g, ' '));
const isCenter = computed(
  () => props.currentPlugin.name === 'rubick-system-feature'
);
const labels = computed(() =>
  config.value.perf.common.lang === 'en-US'
    ? {
        search: 'Search',
        searchHandlers: 'Find a tool for this text…',
        editText: 'Edit clipboard text',
        quickLaunch: 'Quick Launch',
        loading: 'Loading…',
        center: 'Management Center',
        market: 'Plugin Market',
        menu: 'App menu',
        close: 'Close current plugin',
        detach: 'Detach into a separate window',
        manage: 'Manage plugin',
        runtime: 'Runtime settings',
        settings: 'Preferences',
        mode: 'Search layout',
        icons: 'Icon mode',
        list: 'List mode',
        hideOnBlur: 'Hide when inactive',
        language: 'Language',
        tools: 'Developer tools',
        folder: 'Go to Folder…',
        background: 'Hide to background',
        quit: 'Quit Rubick',
      }
    : {
        search: '搜索',
        searchHandlers: '搜索处理功能…',
        editText: '编辑剪贴板文本',
        quickLaunch: '快捷启动',
        loading: '正在加载…',
        center: '管理中心',
        market: '插件市场',
        menu: '更多操作',
        close: '关闭当前插件',
        detach: '分离为独立窗口',
        manage: '管理插件应用',
        runtime: '运行设置',
        settings: '偏好设置',
        mode: '搜索框模式',
        icons: '图标模式',
        list: '列表模式',
        hideOnBlur: '失焦时自动隐藏',
        language: '语言',
        tools: '开发者工具',
        folder: '前往文件夹…',
        background: '退出到后台',
        quit: '结束运行',
      }
);
const activeLabel = computed(() =>
  isCenter.value
    ? labels.value.center
    : props.currentPlugin.cmd || props.currentPlugin.pluginName
);
const trigger = (type: string, data?) =>
  ipcRenderer.send('msg-trigger', { type, data });

const changeValue = (event) => {
  if (props.currentPlugin.name)
    trigger('sendSubInputChangeEvent', { text: event.target.value });
  emit('onSearch', event);
};

const onKeydown = (event: KeyboardEvent) => {
  if (event.isComposing || event.key === 'Process') return;
  const { key, code, ctrlKey, metaKey, shiftKey, altKey } = event;
  const text = (event.target as HTMLInputElement).value;
  const modified = ctrlKey || metaKey || shiftKey || altKey;
  if (!modified && key === 'Backspace' && !text &&
      (props.clipboardFile.length || props.clipboardText || props.currentPlugin.name)) {
    event.preventDefault();
    closeTag();
    return;
  }
  if (props.currentPlugin.name) {
    if (!modified && !isCenter.value && ['ArrowUp', 'ArrowDown', 'Enter'].includes(key)) {
      event.preventDefault();
      trigger('sendPluginSomeKeyDownEvent', { keyCode: code, modifiers: [] });
    }
    return;
  }
  if (!props.resultCount) return;
  const primaryOnly = (isMac ? metaKey && !ctrlKey : ctrlKey && !metaKey) && !shiftKey && !altKey;
  const digit = Number(/^[1-9]$/.test(key) ? key : /^Digit([1-9])$/.exec(code)?.[1]);
  if (primaryOnly && digit <= Math.min(LAUNCHER_DIGIT_LIMIT, props.resultCount)) {
    event.preventDefault();
    if (!event.repeat) emit('choosePlugin', digit - 1);
    return;
  }
  if (modified) return;
  const useHorizontalArrows = props.mode === 'icons' && !text;
  if (key === 'ArrowDown' || (useHorizontalArrows && key === 'ArrowRight')) {
    event.preventDefault();
    emit('changeCurrent', 1);
  } else if (key === 'ArrowUp' || (useHorizontalArrows && key === 'ArrowLeft')) {
    event.preventDefault();
    emit('changeCurrent', -1);
  } else if (key === 'Enter' || (key === ' ' && config.value.perf.common.space && !isFolderPath(text))) {
    event.preventDefault();
    if (!event.repeat) emit('choosePlugin');
  }
};

const closeTag = () => {
  emit('clearClipboard');
  if (props.currentPlugin.name) trigger('removePlugin');
  mainInput.value?.focus();
};

const setCommon = (update) => {
  const cfg = localConfig.getConfig();
  Object.assign(cfg.perf.common, update);
  localConfig.setConfig(cfg);
  refreshLauncherConfig();
};

const getQuickLaunchMenu = (): MenuItemConstructorOptions[] => {
  const groups = [];
  for (const plugin of getGlobal('LOCAL_PLUGINS').getLocalPlugins()) {
    if (plugin.platform?.length && !plugin.platform.includes(process.platform)) continue;
    const entries: MenuItemConstructorOptions[] = [];
    for (const feature of plugin.features || []) {
      const command = quickLaunchCommand(feature, process.platform);
      if (command) entries.push({
        label: feature.explain?.trim() || command,
        click: () => emit('quickLaunch', plugin.name, feature.code),
      });
    }
    if (entries.length) groups.push({ label: plugin.pluginName || plugin.name, submenu: entries });
  }
  return groups.length === 1 ? groups[0].submenu : groups;
};

const showMenu = (event: MouseEvent) => {
  refreshLauncherConfig();
  const copy = labels.value;
  const plugin = props.currentPlugin;
  const common = config.value.perf.common;
  const submenu: MenuItemConstructorOptions[] = [
    {
      label: copy.settings,
      click: () => emit('openMenu', { code: 'settings' }),
    },
    {
      label: copy.mode,
      submenu: (['icons', 'list'] as const).map((mode) => ({
        type: 'radio',
        label: copy[mode],
        checked: (common.launcherMode === 'list' ? 'list' : 'icons') === mode,
        click: () => setCommon({ launcherMode: mode }),
      })),
    },
    {
      type: 'checkbox',
      label: copy.hideOnBlur,
      checked: common.hideOnBlur,
      click: (item) => setCommon({ hideOnBlur: item.checked }),
    },
    {
      label: copy.language,
      submenu: [
        {
          label: '简体中文',
          type: 'radio',
          checked: common.lang === 'zh-CN',
          click: () => setCommon({ lang: 'zh-CN' }),
        },
        {
          label: 'English',
          type: 'radio',
          checked: common.lang === 'en-US',
          click: () => setCommon({ lang: 'en-US' }),
        },
      ],
    },
  ];
  if (plugin.name)
    submenu.push({
      label: copy.tools,
      click: () => trigger('openPluginDevTools'),
    });
  const quickLaunch = getQuickLaunchMenu();
  const menu = Menu.buildFromTemplate([
    ...(quickLaunch.length ? [{ label: copy.quickLaunch, submenu: quickLaunch }] : []),
    {
      label: copy.detach,
      accelerator: getDetachShortcut(config.value.perf.shortCut.separate),
      enabled: !!plugin.name && !props.pluginLoading,
      click: () => trigger('detachPlugin'),
    },
    { type: 'separator' },
    {
      label: copy.manage,
      enabled: !!plugin.name && !isCenter.value,
      click: () => emit('openMenu', { code: 'installed', plugin: plugin.name }),
    },
    { label: copy.runtime, submenu },
    { label: copy.folder, click: () => goToFolder() },
    { type: 'separator' },
    {
      label: copy.background,
      accelerator: 'CommandOrControl+W',
      click: () => trigger('hideMainWindow'),
    },
    { label: copy.quit, role: 'quit' },
  ]);
  const button = (event.currentTarget as HTMLElement).getBoundingClientRect();
  menu.popup({
    window: getCurrentWindow(),
    x: Math.round(button.right),
    y: Math.round(button.bottom),
  });
};

const getIcon = () => {
  const file = props.clipboardFile[0] as any;
  if (file.dataUrl) return file.dataUrl;
  try {
    return ipcRenderer.sendSync('msg-trigger', {
      type: 'getFileIcon',
      data: { path: file.path },
    });
  } catch {
    return require('../assets/file.png');
  }
};

const mainInput = ref(null);
window.rubick.hooks.onShow = () => {
  refreshLauncherConfig();
  if (!props.clipboardEditing) {
    mainInput.value?.focus();
    emit('launcherShow');
  }
};
window.rubick.hooks.onHide = () => emit('launcherHide');
</script>

<style lang="less" scoped>
.rubick-select {
  position: fixed;
  inset: 0 0 auto;
  height: 60px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  cursor: grab;
  background: var(--color-body-bg);
  color: var(--color-text-primary);
}
.rubick-tag,
.clipboard-tag {
  display: flex;
  align-items: center;
  flex: 0 1 auto;
  gap: 7px;
  min-width: 0;
  max-width: 42%;
  padding: 4px 7px;
  border-radius: 8px;
  background: var(--color-list-hover);
  user-select: none;
}
.clipboard-text-tag {
  display: flex;
  align-items: center;
  flex: 0 1 auto;
  gap: 8px;
  min-width: 0;
  max-width: ~"min(222px, 42%)";
  height: 34px;
  padding: 0 8px;
  border: 1px dashed var(--color-text-desc);
  border-radius: 6px;
  background: var(--color-menu-bg);
  color: inherit;
  text-align: start;
  cursor: pointer;
  &:hover, &[aria-expanded='true'] {
    background: var(--color-list-hover);
  }
  &:focus-visible {
    outline: 2px solid var(--ant-primary-color);
    outline-offset: 1px;
  }
  .anticon {
    flex-shrink: 0;
    color: var(--color-text-desc);
  }
}
.center-tag {
  border-radius: 18px;
  font-size: 14px;
  padding-inline: 6px;
  .active-label {
    font-weight: 600;
  }
}
.market-context {
  flex-shrink: 0;
  padding-left: 8px;
  border-left: 1px solid var(--color-border-light);
  color: var(--color-text-desc);
  white-space: nowrap;
}
@media (max-width: 570px) {
  .market-context {
    display: none;
  }
}
.rubick-tag img,
.clipboard-tag img {
  width: 24px;
  height: 24px;
  object-fit: contain;
  border-radius: 5px;
}
.ellipsis {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.main-input {
  flex: 1;
  min-width: 0;
  height: 40px;
  padding: 0 6px;
  background: transparent;
  color: inherit;
  caret-color: var(--ant-primary-color);
  font-size: 22px;
  line-height: 1.4;
  box-shadow: none;
  &--plugin {
    font-size: 18px;
  }
  &::placeholder {
    color: var(--color-text-desc);
  }
  &:focus-visible {
    outline: none;
  }
}
.launcher-actions {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 1px;
}
.launcher-button,
.close-tag {
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 7px;
  padding: 0;
  color: var(--color-text-desc);
  background: transparent;
  cursor: pointer;
  &:hover {
    color: var(--color-text-primary);
    background: var(--color-list-hover);
  }
  &:focus-visible {
    outline: 2px solid var(--ant-primary-color);
    outline-offset: 1px;
  }
}
.close-tag {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  font-size: 12px;
}
.runtime-menu-button {
  width: 26px;
  height: 38px;
  font-size: 20px;
}
.center-button {
  width: 40px;
  height: 40px;
}
.rubick-logo {
  display: block;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  object-fit: contain;
}
</style>
