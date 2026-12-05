<template>
  <div class="settings settings-ui">
    <h1 id="settings-title" class="settings-view-title">
      {{ $t('feature.settings.title') }}
    </h1>
    <div class="settings-tabs" role="tablist" aria-labelledby="settings-title">
      <button
        v-for="tab in tabs"
        :id="`settings-tab-${tab.key}`"
        :key="tab.key"
        class="settings-tab"
        type="button"
        role="tab"
        :aria-selected="selectedTab === tab.key"
        aria-controls="settings-panel"
        :tabindex="selectedTab === tab.key ? 0 : -1"
        @click="selectedTab = tab.key"
        @keydown="moveTab($event, tab.key)"
      >
        {{ $t(tab.label) }}
      </button>
    </div>

    <div
      id="settings-panel"
      class="settings-panel"
      role="tabpanel"
      :aria-labelledby="`settings-tab-${selectedTab}`"
      tabindex="0"
    >
      <UserInfo v-if="selectedTab === 'userInfo'" />
      <template v-else-if="selectedTab === 'normal'">
        <SettingsSection :title="$t('feature.settings.basic.shortcutKey')">
          <SettingsRow
            v-for="item in basicShortcuts"
            :key="item.key"
            :label="$t(item.label)"
            :for-id="`basic-shortcut-${item.key}`"
            field
          >
            <input
              :id="`basic-shortcut-${item.key}`"
              class="settings-input"
              type="text"
              readonly
              :value="shortCut[item.key]"
              aria-describedby="basic-shortcut-hint"
              @focus="setShortcutRecording(true)"
              @blur="setShortcutRecording(false)"
              @keydown="keepRecordingKeys"
              @keyup="changeShortCut($event, item.key)"
            />
          </SettingsRow>
          <p id="basic-shortcut-hint" class="settings-hint">
            {{ tipText }} {{ $t('feature.settings.basic.repeatModifier') }}
          </p>
          <SettingsRow
            v-if="isWindows"
            :label="$t('feature.settings.basic.launcherPresets')"
          >
            <a-button @click="resetDefault('Option')">Alt+Space</a-button>
            <a-button @click="resetDefault('Ctrl')">Ctrl+Space</a-button>
          </SettingsRow>
        </SettingsSection>

        <SettingsSection
          class="launcher-settings"
          :title="$t('feature.settings.basic.advanced')"
        >
          <SettingsRow
            v-for="item in startupToggles"
            :key="item.key"
            :label="$t(item.label)"
          >
            <a-switch
              :aria-label="$t(item.label)"
              :checked="common[item.key]"
              @change="(checked) => changeLauncherSetting(item.key, checked)"
            />
          </SettingsRow>
          <SettingsRow
            :label="$t('feature.settings.basic.detachShortcut')"
            for-id="detach-shortcut"
            field
          >
            <input
              id="detach-shortcut"
              class="settings-input launcher-control shortcut-recorder"
              type="text"
              readonly
              :value="detachShortcutLabel"
              :title="$t('feature.settings.basic.detachRecord')"
              :aria-description="$t('feature.settings.basic.detachRecord')"
              @focus="setShortcutRecording(true)"
              @blur="setShortcutRecording(false)"
              @keydown="changeDetachShortcut"
            />
          </SettingsRow>
          <SettingsRow
            :label="$t('feature.settings.basic.launcherMode')"
            for-id="launcher-mode"
            field
          >
            <a-select
              id="launcher-mode"
              class="launcher-control"
              dropdown-class-name="settings-dropdown"
              aria-describedby="launcher-key-hint"
              :value="common.launcherMode === 'list' ? 'list' : 'icons'"
              :options="launcherModes"
              @change="(mode) => changeLauncherSetting('launcherMode', mode)"
            />
          </SettingsRow>
          <p id="launcher-key-hint" class="settings-hint">
            {{
              $t('feature.settings.basic.launcherKeys', {
                keys: isMac ? '⌘1–9' : 'Ctrl+1–9',
              })
            }}
          </p>
          <SettingsRow :label="$t('feature.settings.basic.springDrag')">
            <a-switch
              :aria-label="$t('feature.settings.basic.springDrag')"
              :checked="common.launcherSpringDrag !== false"
              @change="
                (checked) =>
                  changeLauncherSetting('launcherSpringDrag', checked)
              "
            />
          </SettingsRow>
          <SettingsRow :label="$t('feature.settings.basic.rememberSearch')">
            <a-switch
              :aria-label="$t('feature.settings.basic.rememberSearch')"
              aria-describedby="search-memory-hint"
              :checked="common.rememberSearchInput !== false"
              @change="
                (checked) =>
                  changeLauncherSetting('rememberSearchInput', checked)
              "
            />
          </SettingsRow>
          <SettingsRow
            :label="$t('feature.settings.basic.searchMemoryAge')"
            for-id="search-memory-seconds"
            field
          >
            <a-select
              id="search-memory-seconds"
              class="launcher-control"
              dropdown-class-name="settings-dropdown"
              aria-describedby="search-memory-hint"
              :disabled="common.rememberSearchInput === false"
              :value="timeLimitSeconds(common.searchInputMemorySeconds)"
              :options="timeLimits"
              @change="
                (seconds) =>
                  changeLauncherSetting('searchInputMemorySeconds', seconds)
              "
            />
          </SettingsRow>
          <p id="search-memory-hint" class="settings-hint">
            {{ $t('feature.settings.basic.searchMemoryHint') }}
          </p>
          <SettingsRow :label="$t('feature.settings.basic.autoPaste')">
            <a-switch
              :aria-label="$t('feature.settings.basic.autoPaste')"
              aria-describedby="clipboard-age-hint"
              :checked="clipboardTimingAvailable && common.autoPast === true"
              :disabled="!clipboardTimingAvailable"
              @change="(checked) => changeLauncherSetting('autoPast', checked)"
            />
          </SettingsRow>
          <SettingsRow
            :label="$t('feature.settings.basic.clipboardAge')"
            for-id="clipboard-auto-paste-seconds"
            field
          >
            <a-select
              id="clipboard-auto-paste-seconds"
              class="launcher-control"
              dropdown-class-name="settings-dropdown"
              aria-describedby="clipboard-age-hint"
              :disabled="!clipboardTimingAvailable || !common.autoPast"
              :value="timeLimitSeconds(common.clipboardAutoPasteSeconds)"
              :options="timeLimits"
              @change="
                (seconds) =>
                  changeLauncherSetting('clipboardAutoPasteSeconds', seconds)
              "
            />
          </SettingsRow>
          <p id="clipboard-age-hint" class="settings-hint">
            {{
              $t(
                clipboardTimingAvailable
                  ? 'feature.settings.basic.clipboardAgeHint'
                  : 'feature.settings.basic.clipboardAgeUnavailable'
              )
            }}
          </p>
          <SettingsRow :label="$t('feature.settings.basic.spaceExec')">
            <a-switch
              :aria-label="$t('feature.settings.basic.spaceExec')"
              :checked="common.space"
              @change="(checked) => changeLauncherSetting('space', checked)"
            />
          </SettingsRow>
        </SettingsSection>

        <SettingsSection :title="$t('feature.settings.basic.theme')">
          <SettingsRow :label="$t('feature.settings.basic.darkMode')">
            <a-switch
              :aria-label="$t('feature.settings.basic.darkMode')"
              :checked="common.darkMode"
              @change="(checked) => changeLauncherSetting('darkMode', checked)"
            />
          </SettingsRow>
        </SettingsSection>
        <SettingsSection :title="$t('feature.settings.basic.language')">
          <SettingsRow
            :label="$t('feature.settings.basic.changeLang')"
            for-id="settings-language"
            field
          >
            <a-select
              id="settings-language"
              dropdown-class-name="settings-dropdown"
              :value="common.lang"
              :options="languages"
              @change="changeLanguage"
            />
          </SettingsRow>
        </SettingsSection>
      </template>

      <LocalStart v-else-if="selectedTab === 'localstart'" />
      <template v-else-if="selectedTab === 'global'">
        <SettingsSection :title="$t('feature.settings.global.title')">
          <div v-if="global.length" class="shortcut-list">
            <div class="shortcut-columns settings-help" aria-hidden="true">
              <span>{{ $t('feature.settings.global.shortcutKey') }}</span>
              <span>{{ $t('feature.settings.global.funtionKey') }}</span>
            </div>
            <div
              v-for="(item, index) in global"
              :key="index"
              class="shortcut-columns shortcut-binding"
            >
              <input
                class="settings-input"
                type="text"
                readonly
                :value="item.key"
                :placeholder="$t('feature.settings.global.record')"
                :title="item.key || tipText"
                :aria-label="
                  $t('feature.settings.global.bindingKey', { count: index + 1 })
                "
                aria-describedby="global-shortcut-hint"
                @focus="setShortcutRecording(true)"
                @blur="setShortcutRecording(false)"
                @keydown="keepRecordingKeys"
                @keyup="changeGlobalKey($event, index)"
              />
              <a-input
                :value="item.value"
                :aria-label="
                  $t('feature.settings.global.bindingValue', {
                    count: index + 1,
                  })
                "
                :disabled="!item.key"
                allow-clear
                @change="
                  (event) => changeGlobalValue(index, event.target.value)
                "
              />
              <a-button
                type="text"
                danger
                :aria-label="
                  $t('feature.settings.global.removeBinding', {
                    count: index + 1,
                  })
                "
                :title="$t('feature.settings.actions.remove')"
                @click="deleteGlobalKey(index)"
              >
                <template #icon><DeleteOutlined aria-hidden="true" /></template>
              </a-button>
            </div>
          </div>
          <p v-else class="settings-help settings-empty">
            {{ $t('feature.settings.global.empty') }}
          </p>
          <p
            v-show="global.length"
            id="global-shortcut-hint"
            class="settings-hint"
          >
            {{ tipText }}
          </p>
          <div class="settings-actions settings-actions-start">
            <a-button @click="addConfig">
              <template #icon><PlusOutlined aria-hidden="true" /></template>
              {{ $t('feature.settings.global.addShortcutKey') }}
            </a-button>
          </div>
          <details class="shortcut-instructions">
            <summary>{{ $t('feature.settings.global.instructions') }}</summary>
            <p class="settings-help">
              {{ $t('feature.settings.global.tips') }}
            </p>
            <dl>
              <template v-for="example in examples" :key="example.title">
                <dt>{{ $t(example.title) }}</dt>
                <dd class="settings-help">{{ $t(example.description) }}</dd>
              </template>
            </dl>
          </details>
        </SettingsSection>
      </template>
      <DataBase v-else-if="selectedTab === 'database'" />
      <Localhost v-else-if="selectedTab === 'localhost'" />
    </div>
  </div>
</template>

<script setup>
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons-vue';
import debounce from 'lodash.debounce';
import { computed, onBeforeUnmount, reactive, ref, toRefs, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import localConfig from '@/confOp';
import {
  DEFAULT_DETACH_SHORTCUT,
  getDetachShortcut,
  recordDetachShortcut,
} from '../../../../src/common/utils/launcherShortcuts';
import {
  LAUNCHER_TIME_LIMITS,
  timeLimitSeconds,
} from '../../../../src/common/utils/launcherMemory';
import SettingsSection from './SettingsSection.vue';
import SettingsRow from './SettingsRow.vue';
import Localhost from './localhost.vue';
import UserInfo from './user-info.vue';
import LocalStart from './local-start.vue';
import DataBase from './database.vue';
import keycodes from './keycode';

const { locale, t } = useI18n();
const { ipcRenderer } = window.require('electron');
const tabs = [
  { key: 'userInfo', label: 'feature.settings.account.accountInfo' },
  { key: 'normal', label: 'feature.settings.basic.title' },
  { key: 'localstart', label: 'feature.settings.localstart.title' },
  { key: 'global', label: 'feature.settings.global.title' },
  { key: 'database', label: 'feature.settings.database.title' },
  { key: 'localhost', label: 'feature.settings.intranet.title' },
];
const selectedTab = ref(tabs[0].key);
const moveTab = (event, key) => {
  const index = tabs.findIndex((tab) => tab.key === key);
  const last = tabs.length - 1;
  const next = {
    ArrowLeft: index > 0 ? index - 1 : last,
    ArrowRight: index < last ? index + 1 : 0,
    Home: 0,
    End: last,
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  selectedTab.value = tabs[next].key;
  event.currentTarget.parentElement
    .querySelector(`#settings-tab-${selectedTab.value}`)
    ?.focus();
};

const isWindows = window.rubick.isWindows();
const isMac = window.rubick.isMacOs();
const clipboardTimingAvailable = isMac || isWindows;
const startupToggles = [
  { key: 'start', label: 'feature.settings.basic.autoBoot' },
  { key: 'history', label: 'feature.settings.basic.history' },
];
const basicShortcuts = [
  { key: 'showAndHidden', label: 'feature.settings.basic.showOrHiddle' },
  { key: 'capture', label: 'feature.settings.basic.screenCapture' },
];
const examples = [
  {
    title: 'feature.settings.global.example1',
    description: 'feature.settings.global.tips1',
  },
  {
    title: 'feature.settings.global.example2',
    description: 'feature.settings.global.tips2',
  },
];
const timeLimits = computed(() =>
  LAUNCHER_TIME_LIMITS.map((value) => ({
    value,
    label:
      value < 60
        ? t('feature.settings.basic.durationSeconds', { count: value })
        : t('feature.settings.basic.durationMinutes', { count: value / 60 }),
  }))
);
const launcherModes = computed(() => [
  { value: 'icons', label: t('feature.settings.basic.iconMode') },
  { value: 'list', label: t('feature.settings.basic.listMode') },
]);
const languages = computed(() => [
  { value: 'zh-CN', label: t('feature.settings.basic.cn') },
  { value: 'en-US', label: t('feature.settings.basic.en') },
]);
const tipText = computed(() =>
  t('feature.settings.global.addShortcutKeyTips', {
    optionKeyName: isMac ? 'Option / Command' : 'Alt',
  })
);

const { perf, global: bindings } = localConfig.getConfig();
const state = reactive({
  shortCut: perf.shortCut,
  common: perf.common,
  global: bindings || [],
});
const { shortCut, common, global } = toRefs(state);
const detachShortcutLabel = computed(() =>
  getDetachShortcut(state.shortCut.separate)
    .replace('CommandOrControl', isMac ? 'Command' : 'Ctrl')
    .replace('Control', 'Ctrl')
);

const setConfig = debounce(() => {
  const { perf: latest } = localConfig.getConfig();
  localConfig.setConfig(
    JSON.parse(
      JSON.stringify({
        perf: { ...latest, shortCut: state.shortCut, common: state.common },
        global: state.global,
      })
    )
  );
  ipcRenderer.send('re-register');
}, 500);
watch(state, setConfig, { flush: 'sync' });

const changeLauncherSetting = (key, value) => {
  state.common[key] = value;
  setConfig.flush();
};
const changeLanguage = (lang) => {
  locale.value = lang;
  changeLauncherSetting('lang', lang);
};
const setShortcutRecording = (active) =>
  ipcRenderer.send('launcher:record-detach-shortcut', active);
watch(selectedTab, () => setShortcutRecording(false));
onBeforeUnmount(() => {
  setShortcutRecording(false);
  setConfig.flush();
});

const changeDetachShortcut = (event) => {
  if (event.isComposing || event.repeat) return;
  const shortcut =
    event.key === 'Backspace'
      ? DEFAULT_DETACH_SHORTCUT
      : recordDetachShortcut(event);
  if (!shortcut) return;
  event.preventDefault();
  state.shortCut.separate = shortcut;
  setConfig.flush();
};
const keepRecordingKeys = (event) => {
  if (!event.isComposing && !['Tab', 'Escape'].includes(event.key))
    event.preventDefault();
};
const modifierKeys = {
  17: 'Ctrl',
  18: 'Option',
  16: 'Shift',
  91: 'Command',
  93: 'Command',
};
const functionKey = (keyCode) => keyCode >= 112 && keyCode <= 123;
const pressedModifiers = (event) =>
  [
    event.ctrlKey && event.keyCode !== 17 && 'Ctrl',
    event.shiftKey && event.keyCode !== 16 && 'Shift',
    event.altKey && event.keyCode !== 18 && 'Option',
    event.metaKey && ![91, 93].includes(event.keyCode) && 'Command',
  ].filter(Boolean);
const shortcutKey = (event) =>
  !event.isComposing && !['Tab', 'Escape'].includes(event.key)
    ? keycodes[event.keyCode]?.toUpperCase()
    : undefined;
let lastPress;
const changeShortCut = (event, target) => {
  const key = shortcutKey(event);
  const { keyCode } = event;
  const modifier = modifierKeys[keyCode];
  const now = Date.now();
  if (key && functionKey(keyCode)) state.shortCut[target] = key;
  else if (
    modifier &&
    lastPress?.modifier === modifier &&
    lastPress.target === target &&
    now - lastPress.time < 300
  ) {
    state.shortCut[target] = `${modifier}+${modifier}`;
  } else if (key) {
    const modifiers = pressedModifiers(event);
    if (modifiers.length)
      state.shortCut[target] = [...modifiers, key].join('+');
  }
  lastPress = { modifier, target, time: now };
};
const changeGlobalKey = (event, index) => {
  const key = shortcutKey(event);
  if (!key || modifierKeys[event.keyCode]) return;
  const modifiers = pressedModifiers(event);
  if (modifiers.length || functionKey(event.keyCode))
    state.global[index].key = [...modifiers, key].join('+');
};
const resetDefault = (modifier) => {
  state.shortCut.showAndHidden = `${modifier}+SPACE`;
  setConfig.flush();
};
const changeGlobalValue = (index, value) => {
  state.global[index].value = value;
};
const deleteGlobalKey = (index) => {
  state.global.splice(index, 1);
};
const addConfig = () => state.global.push({ key: '', value: '' });
</script>

<style lang="less" src="./settings.less"></style>

<style scoped>
.shortcut-list {
  display: grid;
  gap: 6px;
}
.shortcut-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr) 32px;
  align-items: center;
  gap: 8px;
  max-width: none;
}
.shortcut-binding .ant-btn {
  padding-inline: 0;
}
.shortcut-instructions {
  padding-block: 8px;
  color: var(--color-text-content);
}
.shortcut-instructions summary {
  width: fit-content;
  margin-bottom: 6px;
  cursor: pointer;
}
.shortcut-instructions dl {
  margin: 10px 0 0;
}
.shortcut-instructions dd {
  margin: 2px 0 8px;
}
</style>
