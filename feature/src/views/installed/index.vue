<template>
  <section class="features-page" :aria-label="$t('feature.center.allFeatures')">
    <header v-if="pluginDetail" class="plugin-header">
      <div class="plugin-hero">
        <PluginIcon :src="pluginDetail.logo" />
        <div class="plugin-meta">
          <div class="plugin-name">
            <h1>{{ pluginDetail.pluginName || pluginDetail.name }}</h1>
            <span v-if="pluginDetail.version" class="plugin-version">
              {{ pluginDetail.version }}
            </span>
          </div>
          <p v-if="pluginDetail.description">{{ pluginDetail.description }}</p>
        </div>
        <a-button
          type="primary"
          shape="round"
          class="plugin-open"
          :disabled="!defaultCommand"
          :title="
            defaultCommand ? undefined : $t('feature.installed.noDirectCommand')
          "
          @click="openDefault"
        >
          <template #icon><CaretRightOutlined aria-hidden="true" /></template>
          {{ $t('feature.installed.open') }}
        </a-button>
      </div>
      <div class="plugin-actions">
        <a-button
          type="text"
          :aria-expanded="showDetails"
          aria-controls="plugin-metadata"
          @click="showDetails = !showDetails"
        >
          <template #icon><InfoCircleOutlined aria-hidden="true" /></template>
          {{ $t('feature.installed.applicationDetails') }}
        </a-button>
        <a-button type="text" @click="openFolder">
          <template #icon><FolderOpenOutlined aria-hidden="true" /></template>
          {{ $t('feature.installed.openFolder') }}
        </a-button>
        <a-popconfirm
          :title="$t('feature.installed.removeConfirm')"
          @confirm="deletePlugin(pluginDetail)"
        >
          <a-button type="text" :loading="removing">
            <template #icon>
              <MinusCircleOutlined aria-hidden="true" />
            </template>
            {{ $t('feature.installed.remove') }}
          </a-button>
        </a-popconfirm>
      </div>
      <dl v-show="showDetails" id="plugin-metadata" class="plugin-metadata">
        <dt>{{ $t('feature.installed.developer') }}</dt>
        <dd>{{ pluginDetail.author || $t('feature.installed.unknown') }}</dd>
        <dt>{{ $t('feature.installed.importSource') }}</dt>
        <dd>{{ pluginDetail.source === 'utools' ? 'uTools' : 'Rubick' }}</dd>
      </dl>
    </header>
    <h1 v-else class="features-title">
      {{ $t('feature.center.allFeatures') }}
    </h1>

    <div v-if="pluginDetail?.source === 'utools'" class="imported-note">
      <WarningOutlined />
      <span>
        {{ $t('feature.installed.importedPluginNote') }}
        {{ (pluginDetail.compatibilityWarnings || []).join('；') }}
      </span>
    </div>
    <div v-if="pluginId && !pluginDetail" class="empty" role="status">
      {{ $t('feature.installed.notFound') }}
    </div>
    <div v-else-if="!groups.length" class="empty">
      <p>{{ $t('feature.installed.tips1') }}</p>
      <router-link :to="{ name: 'finder' }">
        {{ $t('feature.market.title') }}
      </router-link>
      <router-link :to="{ name: 'import' }">
        {{ $t('feature.installed.importFromSoftware') }}
      </router-link>
    </div>
    <template v-else>
      <div
        class="feature-switch"
        role="group"
        :aria-label="$t('feature.center.allFeatures')"
      >
        <button
          v-for="item in modes"
          :key="item.key"
          type="button"
          :aria-pressed="mode === item.key"
          @click="mode = item.key"
        >
          {{ $t('feature.installed.' + item.key, { count: item.count }) }}
        </button>
      </div>
      <p v-if="!visibleGroups.length" class="empty" role="status">
        {{ $t('feature.center.noFeatures') }}
      </p>
      <ul v-else class="feature-list">
        <li
          v-for="group in visibleGroups"
          :key="group.plugin.name + ':' + group.feature.code"
          class="feature-row"
        >
          <div class="feature-heading">
            <span>
              {{
                group.feature.explain ||
                group.plugin.pluginName ||
                group.feature.code
              }}
            </span>
            <span v-if="!pluginDetail" class="feature-owner">
              {{ group.plugin.pluginName || group.plugin.name }}
            </span>
          </div>
          <div class="command-row">
            <PluginIcon v-if="!pluginDetail" :src="group.plugin.logo" />
            <template v-for="(cmd, index) in group.cmds" :key="index">
              <a-dropdown v-if="typeof cmd === 'string'" :trigger="['click']">
                <a-button size="small" class="command-button">
                  {{ cmd }}
                  <DownOutlined />
                </a-button>
                <template #overlay>
                  <a-menu @click="({ key }) => handleCommand(key, group, cmd)">
                    <a-menu-item key="open">
                      <CaretRightOutlined />
                      {{ $t('feature.installed.run') }}
                    </a-menu-item>
                    <a-menu-item key="pin">
                      <PushpinOutlined />
                      {{
                        $t(
                          isPinned(group, cmd)
                            ? 'feature.installed.unpin'
                            : 'feature.installed.pin'
                        )
                      }}
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
              <span v-else class="match-label">
                {{ cmd.label }}
                <small>{{ cmd.type }}</small>
              </span>
            </template>
          </div>
        </li>
      </ul>
    </template>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useStore } from 'vuex';
import { useI18n } from 'vue-i18n';
import {
  CaretRightOutlined,
  DownOutlined,
  FolderOpenOutlined,
  InfoCircleOutlined,
  MinusCircleOutlined,
  PushpinOutlined,
  WarningOutlined,
} from '@ant-design/icons-vue';
import { message } from 'ant-design-vue';
import PluginIcon from '@/components/PluginIcon.vue';

const store = useStore();
const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const pluginId = computed(() => route.params.plugin || route.query.plugin);
const pluginDetail = computed(() =>
  store.getters.installedPlugins.find(
    (plugin) => plugin.name === pluginId.value
  )
);
const mode = ref('commands');
const removing = ref(false);
const showDetails = ref(false);
watch(pluginId, () => {
  mode.value = 'commands';
  showDetails.value = false;
});

const groups = computed(() => {
  const plugins = pluginId.value
    ? [pluginDetail.value].filter(Boolean)
    : store.state.localPlugins;
  return plugins
    .flatMap((plugin) =>
      (plugin.features || []).map((feature) => ({
        plugin,
        feature,
        cmds: (feature.cmds || []).filter(
          (cmd) => typeof cmd === 'string' || cmd?.label
        ),
      }))
    )
    .filter((group) => group.cmds.length);
});
const defaultCommand = computed(() => {
  const group = groups.value.find((item) =>
    item.cmds.some((cmd) => typeof cmd === 'string')
  );
  return (
    group && { group, cmd: group.cmds.find((cmd) => typeof cmd === 'string') }
  );
});
const modes = computed(() => [
  {
    key: 'commands',
    count: groups.value.filter((group) =>
      group.cmds.some((cmd) => typeof cmd === 'string')
    ).length,
  },
  {
    key: 'matches',
    count: groups.value
      .flatMap((group) => group.cmds)
      .filter((cmd) => typeof cmd !== 'string').length,
  },
]);
const visibleGroups = computed(() => {
  const query = store.state.searchValue.toLowerCase();
  return groups.value
    .map((group) => {
      const groupMatches = [
        group.feature.explain,
        group.plugin.pluginName,
      ].some((value) =>
        String(value || '')
          .toLowerCase()
          .includes(query)
      );
      const cmds = group.cmds
        .filter(
          (cmd) => (mode.value === 'commands') === (typeof cmd === 'string')
        )
        .filter(
          (cmd) =>
            groupMatches ||
            String(cmd.label || cmd)
              .toLowerCase()
              .includes(query)
        );
      return { ...group, cmds };
    })
    .filter((group) => group.cmds.length);
});

const panelKey = 'super-panel-user-plugins';
const readPanel = () =>
  window.rubick.db.get(panelKey) || { _id: panelKey, data: [] };
const pinned = ref(readPanel().data);
const sameCommand = (item, group, cmd) =>
  item.name === group.plugin.name &&
  item.ext?.code === group.feature.code &&
  item.cmd === cmd;
const isPinned = (group, cmd) =>
  pinned.value.some((item) => sameCommand(item, group, cmd));
const writePanel = (panel, data) => {
  const res = window.rubick.db.put(
    JSON.parse(JSON.stringify({ ...panel, data }))
  );
  if (res?.error) throw new Error(res.message);
  pinned.value = data;
};

const handleCommand = (key, group, cmd) => {
  const plugin = {
    ...group.plugin,
    cmd,
    ext: { code: group.feature.code, type: 'text', payload: null },
  };
  try {
    if (key === 'open')
      window.rubick.openPlugin(JSON.parse(JSON.stringify(plugin)));
    else {
      const panel = readPanel();
      const data = panel.data.some((item) => sameCommand(item, group, cmd))
        ? panel.data.filter((item) => !sameCommand(item, group, cmd))
        : [...panel.data, plugin];
      writePanel(panel, data);
    }
  } catch (error) {
    message.error(error.message || String(error));
  }
};

const openDefault = () => {
  if (defaultCommand.value)
    handleCommand('open', defaultCommand.value.group, defaultCommand.value.cmd);
};

const openFolder = async () => {
  try {
    const error = await window.market.openPluginFolder(pluginDetail.value.name);
    if (error) message.error(error);
  } catch (error) {
    message.error(error.message || String(error));
  }
};

const deletePlugin = async (plugin) => {
  if (removing.value) return;
  removing.value = true;
  try {
    await window.market.deletePlugin(JSON.parse(JSON.stringify(plugin)));
    store.dispatch('updateLocalPlugin');
    router.replace({ name: 'installed' });
    const panel = readPanel();
    const remaining = panel.data.filter((item) => item.name !== plugin.name);
    if (remaining.length !== panel.data.length) writePanel(panel, remaining);
  } catch (error) {
    message.error(error.message || t('feature.installed.removeFailed'));
  } finally {
    removing.value = false;
  }
};
</script>

<style lang="less" scoped>
.features-page {
  color: var(--color-text-primary);
}
.features-title,
.plugin-header h1 {
  font-size: 19px;
  font-weight: 650;
  color: inherit;
  margin: 0;
  word-break: break-word;
}
.plugin-header {
  border-bottom: 1px solid var(--color-border-light);
  padding-bottom: 10px;
}
.plugin-hero {
  --plugin-icon-size: 54px;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 3px 0 13px;
}
.plugin-meta {
  flex: 1 1 160px;
  min-width: 0;
}
.plugin-name {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 9px;
}
.plugin-version,
.plugin-meta p {
  color: var(--color-text-desc);
  font-size: 13px;
}
.plugin-version {
  font-variant-numeric: tabular-nums;
}
.plugin-meta p {
  margin: 3px 0 0;
  overflow-wrap: anywhere;
}
.plugin-open {
  flex-shrink: 0;
  padding-inline: 14px;
  font-weight: 600;
}
.plugin-open:not(:disabled) {
  color: white;
  background: color-mix(in srgb, var(--ant-primary-color) 68%, #20202a);
  border-color: transparent;
}
.plugin-open:not(:disabled):hover {
  filter: brightness(0.94);
}
.plugin-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 8px;
}
.plugin-actions .ant-btn {
  color: var(--color-text-content);
  padding-inline: 8px;
}
.plugin-actions .ant-btn:hover {
  background: var(--color-list-hover);
}
.plugin-actions .anticon {
  color: var(--color-text-desc);
}
.plugin-metadata {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 12px;
  padding: 8px 10px;
  margin: 5px 0 0;
  border-radius: 6px;
  background: var(--color-menu-bg);
  font-size: 13px;
}
.plugin-metadata dt {
  color: var(--color-text-desc);
}
.plugin-metadata dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.imported-note {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 10px;
  margin: 10px 0;
  border-radius: 6px;
  background: var(--color-warning-bg);
  color: var(--color-warning-text);
  font-size: 12px;
}
.feature-switch {
  display: flex;
  width: fit-content;
  max-width: 100%;
  border-radius: 20px;
  overflow: hidden;
  border: 1px solid var(--color-border-light);
  margin: 16px auto 9px;
}
.feature-switch button {
  border: 0;
  min-width: 94px;
  padding: 4px 13px;
  background: var(--color-body-bg);
  color: var(--color-text-desc);
  cursor: pointer;
}
.feature-switch button + button {
  border-left: 1px solid var(--color-border-light);
}
.feature-switch button:hover,
.feature-switch button[aria-pressed='true'] {
  background: var(--color-list-hover);
  color: var(--color-text-primary);
}
.feature-switch button[aria-pressed='true'] {
  font-weight: 600;
}
.feature-switch button:focus-visible {
  outline: 2px solid var(--ant-primary-color);
  outline-offset: -2px;
}
.feature-list {
  padding: 0;
  margin: 0;
  list-style: none;
}
.feature-row {
  padding: 11px 0;
  border-bottom: 1px solid var(--color-border-light);
}
.feature-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  margin-bottom: 5px;
}
.feature-owner {
  font-size: 12px;
  color: var(--color-text-desc);
}
.command-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  --plugin-icon-size: 22px;
}
.command-row .command-button,
.match-label {
  border-radius: 14px;
  background: var(--color-menu-bg);
  color: var(--color-text-content);
  border: 1px solid var(--color-border-light);
}
.match-label {
  font-size: 13px;
  padding: 2px 7px;
}
.match-label small {
  color: var(--color-text-desc);
}
.empty {
  padding: 24px 0;
  color: var(--color-text-desc);
}
.empty a + a {
  margin-left: 16px;
}
</style>
