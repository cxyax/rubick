<template>
  <section class="market-page" :aria-label="$t('feature.market.title')">
    <nav class="categories" :aria-label="$t('feature.market.categories')">
      <router-link
        v-for="item in categories"
        :key="item.name"
        :to="{ name: item.name }"
        exact-active-class="selected"
      >
        {{ $t('feature.market.' + item.label) }}
      </router-link>
    </nav>
    <template v-if="route.name === 'localPlugin' || status === 'ready'">
      <router-view />
    </template>
    <a-alert
      v-else-if="status === 'error'"
      type="warning"
      show-icon
      :message="$t('feature.market.loadFailed')"
    >
      <template #action>
        <a-button size="small" @click="store.dispatch('init')">
          {{ $t('feature.center.retry') }}
        </a-button>
      </template>
    </a-alert>
    <div
      v-else
      class="market-loading"
      role="status"
      :aria-label="$t('feature.market.loading')"
    >
      <a-skeleton :paragraph="{ rows: 4 }" active />
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useStore } from 'vuex';

const route = useRoute();
const store = useStore();
const status = computed(() => store.state.marketStatus);
const categories = [
  { name: 'finder', label: 'explore' },
  { name: 'worker', label: 'efficiency' },
  { name: 'tools', label: 'searchTool' },
  { name: 'image', label: 'imageTool' },
  { name: 'devPlugin', label: 'developTool' },
  { name: 'system', label: 'systemTool' },
  { name: 'localPlugin', label: 'localPlugin' },
];
</script>

<style scoped>
.categories {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--color-border-light);
  margin-bottom: 14px;
}
.categories a {
  padding: 5px 9px;
  border-radius: 5px;
  color: var(--color-text-desc);
  text-decoration: none;
  font-size: 13px;
}
.categories a:hover,
.categories a.selected {
  background: var(--color-list-hover);
  color: var(--color-text-primary);
}
.categories a.selected {
  font-weight: 600;
}
.categories a:focus-visible {
  outline: 2px solid var(--ant-primary-color);
  outline-offset: 1px;
}
.market-loading {
  padding: 8px 4px;
}
</style>
