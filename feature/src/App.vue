<template>
  <div class="management">
    <aside class="sidebar" :aria-label="$t('feature.center.title')">
      <nav class="sidebar-nav" :aria-label="$t('feature.market.title')">
        <router-link
          :to="{ name: 'finder' }"
          :class="['nav-item', { selected: route.meta.market }]"
        >
          <AppstoreOutlined aria-hidden="true" />
          <span>{{ $t('feature.market.title') }}</span>
        </router-link>
        <router-link
          :to="{ name: 'installed' }"
          class="nav-item"
          exact-active-class="selected"
        >
          <UnorderedListOutlined aria-hidden="true" />
          <span>{{ $t('feature.center.allFeatures') }}</span>
        </router-link>
      </nav>

      <div class="installed-heading" id="installed-heading">
        <span>{{ $t('feature.installed.library') }}</span>
        <span class="installed-count">({{ plugins.length }})</span>
      </div>
      <nav class="installed-nav" aria-labelledby="installed-heading">
        <router-link
          v-for="plugin in plugins"
          :key="plugin.name"
          :to="{ name: 'plugin', params: { plugin: plugin.name } }"
          class="nav-item plugin-link"
          exact-active-class="selected"
          :title="plugin.pluginName || plugin.name"
        >
          <PluginIcon :src="plugin.logo" />
          <span>{{ plugin.pluginName || plugin.name }}</span>
        </router-link>
        <p v-if="!plugins.length" class="sidebar-empty">
          {{ $t('feature.installed.tips1') }}
        </p>
      </nav>
      <router-link
        :to="{ name: 'import' }"
        class="nav-item import-link"
        exact-active-class="selected"
      >
        <ImportOutlined aria-hidden="true" />
        <span>{{ $t('feature.installed.importFromSoftware') }}</span>
      </router-link>
      <footer class="sidebar-footer">
        <router-link
          :to="{ name: 'settings' }"
          class="nav-item profile"
          exact-active-class="selected"
          :title="$t('feature.center.preferences')"
        >
          <PluginIcon :src="perf.custom.logo" />
          <span>{{ $t('feature.center.preferences') }}</span>
        </router-link>
        <router-link
          :to="{ name: 'dev' }"
          class="nav-item developer"
          exact-active-class="selected"
          :aria-label="$t('feature.dev.title')"
          :title="$t('feature.dev.title')"
        >
          <CodeOutlined />
        </router-link>
      </footer>
    </aside>

    <main class="workspace" ref="workspace">
      <router-view />
    </main>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useStore } from 'vuex';
import { useI18n } from 'vue-i18n';
import {
  AppstoreOutlined,
  CodeOutlined,
  ImportOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons-vue';
import localConfig from '@/confOp';
import PluginIcon from '@/components/PluginIcon.vue';

const store = useStore();
const { t } = useI18n();
const router = useRouter();
const route = useRoute();
const workspace = ref(null);
const { perf } = localConfig.getConfig();
const plugins = computed(() => store.getters.installedPlugins);
const isFeaturePage = computed(() =>
  ['installed', 'plugin'].includes(route.name)
);
let category = 'finder';

window.rubick.onPluginEnter(({ code = 'finder', plugin } = {}) => {
  if (plugin && code === 'installed')
    return router.replace({ name: 'plugin', params: { plugin } });
  const name = code === '已安装插件' ? 'installed' : code;
  return router.replace({ name: router.hasRoute(name) ? name : 'finder' });
});

const onSearch = ({ text }) => {
  const query = text.trim();
  store.commit('setSearchValue', query);
  if (!route.meta.market) return;
  if (query && route.name !== 'result') router.replace({ name: 'result' });
  if (!query && route.name === 'result') router.replace({ name: category });
};

const placeholder = computed(() => {
  const total = store.state.totalPlugins.length;
  if (route.meta.market)
    return total
      ? t('feature.market.searchCount', { total })
      : t('feature.market.search');
  if (isFeaturePage.value) return t('feature.center.searchFeatures');
  return t('feature.center.title');
});

watch(placeholder, (value) => window.rubick.setSubInput(onSearch, value), {
  immediate: true,
});
watch(
  () => route.fullPath,
  () => {
    if (route.meta.market && route.name !== 'result') category = route.name;
    if (route.name !== 'result' && store.state.searchValue) {
      store.commit('setSearchValue', '');
      window.rubick.setSubInputValue('');
    }
    if (workspace.value) workspace.value.scrollTop = 0;
  }
);
store.dispatch('init');
</script>

<style lang="less" scoped>
.management {
  display: flex;
  height: 100vh;
  border-top: 1px solid var(--color-border-light);
  color: var(--color-text-primary);
  background: var(--color-body-bg);
  -webkit-app-region: no-drag;
}
.sidebar {
  display: flex;
  flex: 0 0 clamp(168px, 27vw, 224px);
  flex-direction: column;
  min-width: 0;
  padding: 8px;
  gap: 2px;
  border-right: 1px solid var(--color-border-light);
  background: var(--color-menu-bg);
}
.sidebar-nav {
  display: grid;
  gap: 2px;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 36px;
  min-width: 0;
  padding: 4px 10px;
  border-radius: 6px;
  color: var(--color-text-content);
  font-size: 13px;
  text-decoration: none;
  & > span:not(.plugin-icon, .anticon) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  & > .anticon {
    flex: 0 0 auto;
    font-size: 16px;
    color: var(--color-text-desc);
  }
  &:hover,
  &.selected {
    background: var(--color-list-hover);
    color: var(--color-text-primary);
  }
  &.selected {
    font-weight: 600;
  }
  &:focus-visible {
    outline: 2px solid var(--ant-primary-color);
    outline-offset: -2px;
  }
}
.installed-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 10px 4px;
  color: var(--color-text-desc);
  font-size: 12px;
}
.installed-count {
  font-variant-numeric: tabular-nums;
}
.installed-nav {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
}
.plugin-link {
  min-height: 35px;
}
.sidebar-empty {
  margin: 7px 10px;
  font-size: 13px;
  color: var(--color-text-desc);
}
.import-link {
  flex-shrink: 0;
}
.sidebar-footer {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  border-top: 1px solid var(--color-border-light);
  margin-top: 4px;
  padding-top: 5px;
  .profile {
    flex: 1;
    --plugin-icon-size: 28px;
  }
  .developer {
    flex: 0 0 auto;
    padding-inline: 9px;
  }
}
.workspace {
  flex: 1;
  min-width: 0;
  overflow: auto;
  padding: 16px 18px;
  scrollbar-width: thin;
}
@media (max-width: 580px) {
  .sidebar {
    flex-basis: 148px;
  }
  .workspace {
    padding-inline: 12px;
  }
  .nav-item {
    gap: 7px;
    padding-inline: 6px;
  }
}
</style>
