<template>
  <PluginList
    v-if="matches.length"
    :title="$t('feature.market.searchResult')"
    :list="matches"
  />
  <p v-else class="empty" role="status">{{ $t('feature.market.noResults') }}</p>
</template>

<script setup>
import { computed } from 'vue';
import { useStore } from 'vuex';
import PluginList from './plugin-list.vue';

const store = useStore();
const matches = computed(() => {
  const query = store.state.searchValue.toLowerCase();
  return store.state.totalPlugins.filter((plugin) =>
    [plugin.pluginName, plugin.description].some((value) =>
      String(value || '')
        .toLowerCase()
        .includes(query)
    )
  );
});
</script>

<style scoped>
.empty {
  padding: 20px 0;
  color: var(--color-text-desc);
}
</style>
