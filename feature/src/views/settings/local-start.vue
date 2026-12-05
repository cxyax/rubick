<template>
  <SettingsSection
    class="local-start-section"
    :class="{ 'drop-target-active': dragging }"
    :title="$t('feature.settings.localstart.title')"
    :description="$t('feature.settings.localstart.hint')"
    @dragenter.prevent="markDropTarget"
    @dragover.prevent="markDropTarget"
    @dragleave="leaveDropTarget"
    @drop.prevent="dropFile"
  >
    <p v-if="!localStartList.length" class="settings-help settings-empty">
      {{ $t('feature.settings.localstart.empty') }}
    </p>
    <div v-else>
      <SettingsRow
        v-for="(item, index) in localStartList"
        :key="index"
        class="settings-entry"
        :label="item.name"
        :description="item.desc"
      >
        <template #icon><PluginIcon :src="item.icon" /></template>
        <template v-if="item.del" #detail>
          <p class="settings-help missing-path">{{ $t('feature.settings.localstart.missing') }}</p>
        </template>
        <a-button :aria-label="$t('feature.settings.localstart.removeItem', { name: item.name })" @click="remove(item)">
          {{ $t('feature.settings.actions.remove') }}
        </a-button>
      </SettingsRow>
    </div>
  </SettingsSection>
</template>

<script setup>
import { ref } from 'vue';
import PluginIcon from '@/components/PluginIcon.vue';
import SettingsSection from './SettingsSection.vue';
import SettingsRow from './SettingsRow.vue';

const fs = window.require('fs');
const process = window.require('process');

const dbId = 'rubick-local-start-app';

const localStartList = ref(window.rubick.dbStorage.getItem(dbId) || []);
const dragging = ref(false);

const checkFileExists = () => {
  localStartList.value = localStartList.value.map((plugin) => {
    if (!fs.existsSync(plugin.desc)) {
      return {
        ...plugin,
        del: true,
      };
    }
    return plugin;
  });
};

checkFileExists();

const dropFile = (e) => {
  dragging.value = false;
  const files = Array.from(e.dataTransfer.files).filter((file) => file.path).map((file) => {
    const action =
      process.platform === 'win32'
        ? `start "dummyclient" "${file.path}"`
        : `open ${file.path.replace(/ /g, '\\ ')}`;
    const plugin = {
      icon: window.rubick.getFileIcon(file.path),
      value: 'plugin',
      desc: file.path,
      pluginType: 'app',
      name: file.name,
      action,
      keyWords: [file.name],
      names: [file.name],
    };
    window.market.addLocalStartPlugin(plugin);
    return plugin;
  });
  if (!files.length) return;
  localStartList.value = [...localStartList.value, ...files];
  window.rubick.dbStorage.setItem(
    dbId,
    JSON.parse(JSON.stringify(localStartList.value))
  );
};

const remove = (item) => {
  localStartList.value = localStartList.value.filter(
    (app) => app.desc !== item.desc
  );
  window.rubick.dbStorage.setItem(
    dbId,
    JSON.parse(JSON.stringify(localStartList.value))
  );
  window.market.removeLocalStartPlugin(JSON.parse(JSON.stringify(item)));
};

const markDropTarget = (event) => {
  if (event.dataTransfer.types.includes('Files')) dragging.value = true;
};
const leaveDropTarget = (event) => {
  if (!event.currentTarget.contains(event.relatedTarget)) dragging.value = false;
};
</script>

<style scoped>
.local-start-section {
  min-height: 116px;
  align-content: start;
  border-radius: 4px;
}
.drop-target-active {
  outline: 2px dashed var(--ant-primary-color);
  outline-offset: 6px;
  background: var(--color-menu-bg);
}
.missing-path {
  color: var(--settings-danger);
}
</style>