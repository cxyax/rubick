<template>
  <SettingsSection :title="$t('feature.settings.account.themeColor')">
    <SettingsRow
      :label="$t('feature.settings.account.preset')"
      for-id="settings-theme"
      field
    >
      <a-select
        id="settings-theme"
        dropdown-class-name="settings-dropdown"
        :value="custom.theme"
        :options="presets"
        @change="changeTheme"
      />
    </SettingsRow>
  </SettingsSection>
  <SettingsSection :title="$t('feature.settings.account.personalized')">
    <SettingsRow
      :label="$t('feature.settings.account.greeting')"
      for-id="settings-greeting"
      field
    >
      <a-input id="settings-greeting" v-model:value="custom.placeholder" />
    </SettingsRow>
    <SettingsRow
      :label="$t('feature.settings.account.name')"
      for-id="settings-name"
      field
    >
      <a-input id="settings-name" v-model:value="custom.username" />
    </SettingsRow>
    <SettingsRow :label="$t('feature.settings.account.logo')">
      <PluginIcon class="settings-avatar" :src="custom.logo" />
      <a-button @click="changeLogo">
        {{ $t('feature.settings.account.replace') }}
      </a-button>
    </SettingsRow>
  </SettingsSection>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import debounce from 'lodash.debounce';
import localConfig from '@/confOp';
import * as Themes from '@/assets/constans';
import PluginIcon from '@/components/PluginIcon.vue';
import SettingsSection from './SettingsSection.vue';
import SettingsRow from './SettingsRow.vue';

const { t } = useI18n();
const { ipcRenderer } = window.require('electron');
const custom = ref(localConfig.getConfig().perf.custom || {});
const presets = computed(() =>
  ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'].map((value) => ({
    value,
    label: t('feature.settings.account.' + value.toLowerCase()),
  }))
);
const setConfig = debounce(() => {
  const { perf } = localConfig.getConfig();
  localConfig.setConfig(
    JSON.parse(JSON.stringify({ perf: { ...perf, custom: custom.value } }))
  );
  ipcRenderer.send('re-register');
}, 500);
watch(custom, setConfig, { deep: true, flush: 'sync' });
onBeforeUnmount(() => setConfig.flush());

const changeLogo = () => {
  const [logoPath] =
    window.rubick.showOpenDialog({
      title: t('feature.settings.account.chooseLogo'),
      filters: [{ name: 'PNG', extensions: ['png'] }],
      properties: ['openFile'],
    }) || [];
  if (logoPath) {
    custom.value.logo = window.require('url').pathToFileURL(logoPath).href;
    setConfig.flush();
  }
};
const changeTheme = (preset) => {
  custom.value = { ...custom.value, ...Themes[preset] };
  setConfig.flush();
};
</script>

<style scoped>
.settings-avatar {
  --plugin-icon-size: 36px;
}
</style>
