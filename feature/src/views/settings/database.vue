<template>
  <SettingsSection :title="$t('feature.settings.database.backup')">
    <SettingsRow
      :label="$t('feature.settings.database.account')"
      :description="
        configured
          ? $t(`feature.settings.database.provider.${savedAccount.suport}`)
          : $t('feature.settings.database.notConfigured')
      "
    >
      <a-button @click="openSettings">
        {{ $t('feature.settings.database.configure') }}
      </a-button>
    </SettingsRow>
    <SettingsRow
      :label="$t('feature.settings.database.exportTitle')"
      :description="$t('feature.settings.database.exportHint')"
    >
      <a-button @click="exportData">
        <template #icon><ExportOutlined aria-hidden="true" /></template>
        {{ $t('feature.settings.database.exportAction') }}
      </a-button>
    </SettingsRow>
    <SettingsRow
      :label="$t('feature.settings.database.importTitle')"
      :description="$t('feature.settings.database.importHint')"
    >
      <a-button danger @click="requestImport">
        <template #icon><ImportOutlined aria-hidden="true" /></template>
        {{ $t('feature.settings.database.importAction') }}
      </a-button>
    </SettingsRow>
  </SettingsSection>

  <SettingsSection :title="$t('feature.settings.database.documents')">
    <p v-if="!dataPlugins.length" class="settings-help settings-empty">
      {{ $t('feature.settings.database.empty') }}
    </p>
    <div v-else>
      <SettingsRow
        v-for="item in dataPlugins"
        :key="item.name"
        class="settings-entry"
        :label="item.label"
        :description="
          $t(
            'feature.settings.database.documentCount',
            { count: item.keys.length },
            item.keys.length
          )
        "
      >
        <template #icon><PluginIcon :src="item.logo" /></template>
        <a-button
          v-if="item.available"
          :loading="item.available.isloading"
          @click="downloadPlugin(item.available)"
        >
          {{ $t('feature.dev.install') }}
        </a-button>
        <a-button
          :aria-label="
            $t('feature.settings.database.viewPlugin', { name: item.label })
          "
          @click="selected = item"
        >
          {{ $t('feature.settings.database.view') }}
        </a-button>
      </SettingsRow>
    </div>
  </SettingsSection>

  <a-drawer
    class="settings-overlay"
    :visible="!!selected"
    width="min(400px, 100vw)"
    :title="selected?.label"
    placement="right"
    @close="selected = null"
  >
    <p v-if="!selected?.keys.length" class="settings-help settings-empty">
      {{ $t('feature.settings.database.empty') }}
    </p>
    <button
      v-for="key in selected?.keys"
      :key="key"
      type="button"
      class="settings-document-key"
      @click="showDetail(key)"
    >
      {{ key }}
    </button>
  </a-drawer>
  <a-modal
    v-model:visible="showDocument"
    class="settings-document-dialog"
    wrap-class-name="settings-overlay"
    :title="detailKey"
    :footer="null"
    centered
  >
    <pre class="settings-document">{{ JSON.stringify(detail, null, 2) }}</pre>
  </a-modal>
  <a-modal
    v-model:visible="confirmImport"
    wrap-class-name="settings-overlay"
    :title="$t('feature.settings.database.confirmTitle')"
    :ok-text="$t('feature.settings.database.confirmAction')"
    :cancel-text="$t('feature.settings.actions.cancel')"
    :ok-button-props="{ danger: true }"
    centered
    @ok="importData"
  >
    <p class="settings-confirm-copy">
      {{ $t('feature.settings.database.confirmHint') }}
    </p>
  </a-modal>
  <a-modal
    v-model:visible="showSetting"
    wrap-class-name="settings-overlay"
    :title="$t('feature.settings.database.configureTitle')"
    :footer="null"
    centered
  >
    <button
      v-if="formState.suport === 'jianguo'"
      type="button"
      class="settings-help settings-inline-link"
      @click="openHelp"
    >
      {{ $t('feature.settings.database.nutstoreHelp') }}
    </button>
    <a-form
      class="settings-form"
      :model="formState"
      name="webdav-settings"
      autocomplete="off"
      @finish="handleOk"
    >
      <a-form-item
        :label="$t('feature.settings.database.providerLabel')"
        name="suport"
      >
        <a-select
          v-model:value="formState.suport"
          dropdown-class-name="settings-dropdown"
        >
          <a-select-option value="jianguo">
            {{ $t('feature.settings.database.provider.jianguo') }}
          </a-select-option>
          <a-select-option value="auto">
            {{ $t('feature.settings.database.provider.auto') }}
          </a-select-option>
        </a-select>
      </a-form-item>
      <a-form-item
        v-if="formState.suport === 'auto'"
        :label="$t('feature.settings.database.server')"
        name="url"
        :rules="[
          {
            required: true,
            message: $t('feature.settings.database.serverRequired'),
          },
        ]"
      >
        <a-input v-model:value="formState.url" />
      </a-form-item>
      <a-form-item
        :label="$t('feature.settings.database.username')"
        name="username"
        :rules="[
          {
            required: true,
            message: $t('feature.settings.database.usernameRequired'),
          },
        ]"
      >
        <a-input v-model:value="formState.username" />
      </a-form-item>
      <a-form-item
        :label="$t('feature.settings.database.password')"
        name="password"
        :rules="[
          {
            required: true,
            message: $t('feature.settings.database.passwordRequired'),
          },
        ]"
      >
        <a-input-password v-model:value="formState.password" />
      </a-form-item>
      <div class="settings-actions">
        <a-button @click="showSetting = false">
          {{ $t('feature.settings.actions.cancel') }}
        </a-button>
        <a-button type="primary" html-type="submit">
          {{ $t('feature.settings.actions.save') }}
        </a-button>
      </div>
    </a-form>
  </a-modal>
</template>

<script setup>
import { computed, reactive, ref } from 'vue';
import { useStore } from 'vuex';
import { useI18n } from 'vue-i18n';
import { ExportOutlined, ImportOutlined } from '@ant-design/icons-vue';
import { message } from 'ant-design-vue';
import PluginIcon from '@/components/PluginIcon.vue';
import SettingsRow from './SettingsRow.vue';
import SettingsSection from './SettingsSection.vue';
import logo from '@/assets/logo.png';

const { t } = useI18n();
const store = useStore();
const configKey = 'rubick-db-jg-webdav';
const nutstoreUrl = 'https://dav.jianguoyun.com/dav/';
const savedAccount = ref({
  url: nutstoreUrl,
  username: '',
  password: '',
  suport: 'jianguo',
  ...window.rubick.dbStorage.getItem(configKey),
});
const configured = computed(() =>
  Boolean(savedAccount.value.username && savedAccount.value.password)
);
const formState = reactive({ ...savedAccount.value });
const showSetting = ref(false);
const confirmImport = ref(false);
const selected = ref(null);
const showDocument = ref(false);
const detailKey = ref('');
const detail = ref(null);

const openSettings = () => {
  Object.assign(formState, savedAccount.value);
  showSetting.value = true;
};
const handleOk = () => {
  const account = {
    ...formState,
    url: formState.suport === 'jianguo' ? nutstoreUrl : formState.url,
  };
  window.rubick.dbStorage.setItem(configKey, account);
  savedAccount.value = account;
  showSetting.value = false;
  message.success(t('feature.settings.database.saved'));
};
const exportData = () => {
  if (!configured.value) return openSettings();
  window.market.dbDump({ ...savedAccount.value });
};
const requestImport = () => {
  if (!configured.value) return openSettings();
  confirmImport.value = true;
};
const importData = () => {
  confirmImport.value = false;
  window.market.dbImport({ ...savedAccount.value });
};
const openHelp = () =>
  window.rubick.shellOpenExternal('https://help.jianguoyun.com/?p=2064');
const showDetail = (key) => {
  detail.value = window.rubick.db.get(key);
  detailKey.value = key;
  showDocument.value = true;
};

const pluginsData = window.rubick.db.get('RUBICK_PLUGIN_INFO');
const dataPlugins = computed(() =>
  (pluginsData?.data || []).map(({ name, keys }) => {
    const main = name === 'rubick-system-feature';
    const local = store.state.localPlugins.find((item) => item.name === name);
    const remote = store.state.totalPlugins.find((item) => item.name === name);
    return {
      name,
      keys: keys || [],
      label: main
        ? t('feature.settings.database.mainApp')
        : local?.pluginName || remote?.pluginName || name,
      logo: main ? logo : local?.logo || remote?.logo,
      available: !main && !local && !remote?.isdownload ? remote : null,
    };
  })
);
const downloadPlugin = async (plugin) => {
  store.dispatch('startDownload', plugin.name);
  try {
    await window.market.downloadPlugin(JSON.parse(JSON.stringify(plugin)));
    message.success(
      t('feature.dev.installSuccess', { pluginName: plugin.pluginName })
    );
  } catch (error) {
    message.error(error.message || String(error));
  } finally {
    store.dispatch('finishDownload', plugin.name);
  }
};
</script>

<style>
.settings-document-key {
  display: block;
  width: 100%;
  min-height: 34px;
  padding: 5px 8px;
  border: 0;
  border-bottom: 1px solid var(--color-border-light);
  background: transparent;
  color: var(--color-text-content);
  font: inherit;
  text-align: start;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.settings-document-key:hover {
  background: var(--color-list-hover);
}
.settings-document {
  max-height: 56vh;
  margin: 0;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  color: var(--color-text-content);
}
.settings-document-dialog .ant-modal-title {
  padding-inline-end: 20px;
  overflow-wrap: anywhere;
}
.settings-inline-link {
  margin: 0 0 10px;
  padding: 0;
  border: 0;
  background: transparent;
  text-align: start;
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.settings-confirm-copy {
  margin: 0;
}
</style>
