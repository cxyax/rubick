<template>
  <div v-if="entries.length || showCategories" class="options">
    <div
      v-if="showCategories"
      class="category-strip"
      role="group"
      :aria-label="copy.filterLabel"
      :style="{ height: `${LAUNCHER_CATEGORY_HEIGHT}px` }"
    >
      <button
        v-for="key in SEARCH_CATEGORIES"
        :key="key"
        type="button"
        class="category-chip"
        :aria-pressed="key === category"
        :aria-controls="entries.length ? 'launcher-results' : undefined"
        @mousedown.prevent
        @click="emit('selectCategory', key)"
      >
        {{ copy.categories[key] }}
      </button>
    </div>
    <p v-if="showCategories && resultsReady && !entries.length" class="category-empty" role="status">
      {{ copy.empty[category] }}
    </p>
    <ul
      v-if="entries.length"
      id="launcher-results"
      ref="viewport"
      :class="['launcher-results', `mode-${mode}`]"
      :style="{
        '--launcher-columns': columns,
        '--launcher-row-height': `${launcherRowHeight[mode]}px`,
      }"
      role="listbox"
      :aria-label="isHistory ? copy.history : copy.results"
    >
      <li
        v-for="(entry, index) in entries"
        :id="`launcher-result-${index}`"
        :key="index"
        class="result-option"
        role="option"
        :aria-selected="currentSelect === index"
        :aria-keyshortcuts="
          entry.shortcut
            ? `${isMac ? 'Meta' : 'Control'}+${index + 1}`
            : undefined
        "
        :title="
          entry.description
            ? `${entry.name} — ${entry.description}`
            : entry.name
        "
        @click="emit('choosePlugin', index)"
        @contextmenu="openMenu($event, entry.item)"
      >
        <a-avatar
          class="result-icon"
          shape="square"
          :size="28"
          :src="entry.icon"
          alt=""
          aria-hidden="true"
        >
          <template #icon><AppstoreOutlined /></template>
        </a-avatar>
        <span class="result-copy">
          <span class="result-name">
            <template v-if="entry.match">
              <span v-text="entry.name.slice(0, entry.match[0])" />
              <mark v-text="entry.name.slice(entry.match[0], entry.match[1] + 1)" />
              <span v-text="entry.name.slice(entry.match[1] + 1)" />
            </template>
            <template v-else>{{ entry.name }}</template>
          </span>
          <span
            v-if="entry.description && mode === 'list'"
            class="result-description"
          >
            {{ entry.description }}
          </span>
        </span>
        <span
          v-if="showCategories && category === 'all' && mode === 'list' && entry.item.resultCategory"
          class="result-kind"
        >
          {{ copy.categories[entry.item.resultCategory] }}
        </span>
        <PushpinFilled
          v-if="isHistory && entry.item.pin"
          class="result-pin"
          :title="copy.pinned"
        />
        <kbd
          v-if="mode === 'list' && entry.shortcut"
          class="result-shortcut"
          aria-hidden="true"
        >
          {{ entry.shortcut }}
        </kbd>
      </li>
    </ul>
  </div>
</template>

<script lang="ts" setup>
import {
  computed,
  defineEmits,
  defineProps,
  PropType,
  ref,
  toRaw,
  watch,
} from 'vue';
import { AppstoreOutlined, PushpinFilled } from '@ant-design/icons-vue';
import { launcherConfig } from '../confOp';
import {
  LAUNCHER_CATEGORY_HEIGHT,
  LAUNCHER_DIGIT_LIMIT,
  LauncherMode,
  launcherRowHeight,
} from '@/common/utils/getWindowHeight';
import {
  SEARCH_CATEGORIES,
  ResultCategory,
  SearchCategory,
} from '@/common/utils/launcherCategories';

type HistoryLogos = ReadonlyMap<string, string | undefined>;

interface LauncherItem {
  name: string;
  resultCategory?: ResultCategory;
  icon?: string;
  logo?: string;
  originName?: string;
  pluginType?: string;
  cmd?: unknown;
  pluginName?: string;
  _name?: string;
  desc?: string;
  description?: string;
  feature?: { explain?: string };
  match?: [number, number] | false;
  pin?: boolean;
}

declare const __static: string;

const props = defineProps({
  items: { type: Array as PropType<LauncherItem[]>, required: true },
  pluginHistory: { type: Array as PropType<LauncherItem[]>, required: true },
  historyLogos: { type: Object as PropType<HistoryLogos>, required: true },
  isHistory: Boolean,
  showCategories: Boolean,
  resultsReady: Boolean,
  category: { type: String as PropType<SearchCategory>, default: 'all' },
  mode: { type: String as PropType<LauncherMode>, required: true },
  columns: { type: Number, required: true },
  searchValue: { type: [String, Number], default: '' },
  currentSelect: { type: Number, default: 0 },
});
const emit = defineEmits(['choosePlugin', 'setPluginHistory', 'selectCategory']);
const isMac = window.rubick.isMacOs();
const { Menu } = window.require('@electron/remote');
const path = window.require('path');
const viewport = ref<HTMLElement | null>(null);
const copy = computed(() =>
  launcherConfig.value.perf.common.lang === 'en-US'
    ? {
        filterLabel: 'Filter search results',
        categories: { all: 'All', app: 'Apps', file: 'Files', folder: 'Folders', plugin: 'Plugins' },
        empty: {
          all: 'No matches. Try a different search.',
          app: 'No matching apps.',
          file: 'No matching files. Add a file in Preferences → Local launch.',
          folder: 'No matching folders. Add a folder in Local launch or enter a path starting with /.',
          plugin: 'No matching plugin commands.',
        },
        history: 'Recently used',
        results: 'Search results',
        pinned: 'Pinned',
        remove: 'Remove from recent items',
        pin: 'Pin to launcher',
        unpin: 'Unpin from launcher',
      }
    : {
        filterLabel: '筛选搜索结果',
        categories: { all: '全部', app: '应用', file: '文件', folder: '文件夹', plugin: '插件' },
        empty: {
          all: '没有匹配结果，换个关键词试试。',
          app: '没有匹配的应用。',
          file: '没有匹配的文件。可在「偏好设置 → 本地启动」添加文件。',
          folder: '没有匹配的文件夹。可在「本地启动」添加文件夹，或输入以 / 开头的路径。',
          plugin: '没有匹配的插件指令。',
        },
        history: '最近使用',
        results: '搜索结果',
        pinned: '已固定',
        remove: '从使用记录中删除',
        pin: '固定到搜索面板',
        unpin: '从搜索面板取消固定',
      }
);

const itemIcon = (item: LauncherItem) => {
  const name = item.originName || item.name;
  // Recent items can still point to an ASAR removed by reimport.
  if (props.isHistory && item.pluginType !== 'app' && props.historyLogos.has(name)) {
    return props.historyLogos.get(name);
  }
  return item.icon || item.logo;
};

const entries = computed(() =>
  props.items.map((item, index) => ({
    item,
    icon: itemIcon(item),
    name: props.isHistory
      ? (typeof item.cmd === 'string' && item.cmd) ||
        item.pluginName ||
        item._name ||
        item.name
      : item.name,
    description: item.desc || item.feature?.explain || item.description || '',
    match:
      !props.isHistory && props.searchValue && Array.isArray(item.match)
        ? item.match
        : null,
    shortcut:
      index < LAUNCHER_DIGIT_LIMIT
        ? `${isMac ? '⌘' : 'Ctrl+'}${index + 1}`
        : '',
  }))
);

watch(
  [() => props.items, () => props.currentSelect],
  () => {
    viewport.value
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  },
  { flush: 'post' }
);

const openMenu = (event: MouseEvent, item: LauncherItem) => {
  if (!props.isHistory) return;
  event.preventDefault();
  const icon = (name: string) => path.join(__static, 'icons', `${name}@2x.png`);
  Menu.buildFromTemplate([
    {
      label: copy.value.remove,
      icon: icon('delete'),
      click: () =>
        emit(
          'setPluginHistory',
          props.pluginHistory
            .filter((entry) => entry.name !== item.name)
            .map(toRaw)
        ),
    },
    {
      label: item.pin ? copy.value.unpin : copy.value.pin,
      icon: icon(item.pin ? 'unpin' : 'pin'),
      click: () =>
        emit(
          'setPluginHistory',
          props.pluginHistory.map((entry) =>
            entry.name === item.name
              ? { ...toRaw(entry), pin: !item.pin }
              : toRaw(entry)
          )
        ),
    },
  ]).popup({ x: event.clientX, y: event.clientY });
};
</script>

<style lang="less" scoped>
.options {
  position: absolute;
  inset: 60px 0 0;
  z-index: 99;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--color-body-bg);
}
.category-strip {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: 6px;
  padding: 0 16px;
  border-top: 1px solid var(--color-border-light);
  overflow-x: auto;
}
.category-chip {
  flex: none;
  height: 25px;
  padding: 0 11px;
  border: 0;
  border-radius: 6px;
  background: var(--color-list-hover);
  color: var(--color-text-desc);
  font: inherit;
  font-size: 13px;
  white-space: nowrap;
  cursor: pointer;
  &:hover { color: var(--color-text-primary); }
  &[aria-pressed='true'] {
    background: var(--color-text-primary);
    color: var(--color-body-bg);
    font-weight: 600;
  }
  &:focus-visible {
    outline: 2px solid var(--ant-primary-color);
    outline-offset: 2px;
  }
}
.category-empty {
  flex: 1;
  display: flex;
  align-items: center;
  overflow: auto;
  margin: 0;
  padding: 4px 16px;
  border-top: 1px solid var(--color-border-light);
  color: var(--color-text-desc);
  font-size: 13px;
}
.launcher-results {
  flex: 1;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  display: grid;
  grid-template-columns: repeat(var(--launcher-columns), minmax(0, 1fr));
  grid-auto-rows: var(--launcher-row-height);
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--color-border-light);
}
.result-option {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  gap: 10px;
  padding: 0 16px;
  border-bottom: 1px solid var(--color-border-light);
  color: var(--color-text-content);
  cursor: pointer;
  user-select: none;
  &:hover,
  &[aria-selected='true'] {
    background: var(--color-list-hover);
    color: var(--color-text-primary);
  }
}
.result-icon {
  flex: 0 0 auto;
  background: transparent;
  border-radius: 6px;
  &:not(.ant-avatar-image) {
    background: var(--color-menu-bg);
    color: var(--color-text-desc);
  }
}
.result-copy {
  flex: 1;
  min-width: 0;
}
.result-name,
.result-description {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.4;
}
.result-name {
  font-size: 16px;
  mark {
    padding: 0;
    color: inherit;
    background: transparent;
    font-weight: 700;
  }
}
.result-description {
  color: var(--color-text-desc);
  font-size: 14px;
}
.result-kind,
.result-shortcut,
.result-pin {
  flex: 0 0 auto;
  color: var(--color-text-desc);
  font-size: 12px;
}
.result-shortcut {
  font-family: inherit;
  font-variant-numeric: tabular-nums;
  border: 1px solid var(--color-border-light);
  border-radius: 4px;
  padding: 0 5px;
}
.mode-icons {
  border-top-style: dashed;
  .result-option {
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    padding: 0 6px;
    text-align: center;
    border-inline-end: 1px dashed var(--color-border-light);
    border-bottom: 0;
  }
  .result-copy {
    flex: 0 0 auto;
    width: 100%;
  }
  .result-name {
    font-size: 13px;
  }
  .result-pin {
    position: absolute;
    inset: 5px 5px auto auto;
  }
}
</style>
