<template>
  <div class="finder">
    <Carousel
      v-if="data.banners?.length"
      :items-to-show="Math.min(data.banners.length, 2)"
    >
      <Slide v-for="banner in data.banners" :key="banner.src">
        <button
          type="button"
          class="banner"
          :aria-label="banner.title || $t('feature.market.explore')"
          @click="jumpTo(banner.link)"
        >
          <img :src="banner.src" alt="" />
        </button>
      </Slide>
    </Carousel>
    <PluginList
      v-if="featured.length"
      :title="$t('feature.market.finder.recommended')"
      :list="featured"
    />
    <PluginList
      v-if="essentials.length"
      :title="$t('feature.market.finder.must')"
      :list="essentials"
    />
    <PluginList
      v-if="latest.length"
      :title="$t('feature.market.finder.lastUpdated')"
      :list="latest"
    />
    <p v-else-if="!featured.length && !essentials.length" class="market-empty">
      {{ $t('feature.market.noResults') }}
    </p>
  </div>
</template>

<script setup>
import { ref, computed, onBeforeMount } from 'vue';
import { useStore } from 'vuex';
import 'vue3-carousel/dist/carousel.css';
import { Carousel, Slide } from 'vue3-carousel';
import request from '@/assets/request/index';
import PluginList from './plugin-list.vue';

const store = useStore();
const data = ref({});
const catalog = computed(
  () => new Map(store.state.totalPlugins.map((plugin) => [plugin.name, plugin]))
);
const fromList = (list) =>
  (Array.isArray(list) ? list : [])
    .map((name) => catalog.value.get(name))
    .filter(Boolean);
const featured = computed(() => fromList(data.value.recommend));
const essentials = computed(() => fromList(data.value.must));
const latest = computed(() => {
  const recent = fromList(data.value.new);
  return recent.length ? recent : store.state.totalPlugins;
});

onBeforeMount(async () => {
  try {
    data.value = (await request.getFinderDetail()) || {};
  } catch {
    /* The catalog remains usable without curated recommendations. */
  }
});
const jumpTo = (url) => {
  if (typeof url === 'string' && /^https?:/i.test(url))
    window.rubick.shellOpenExternal(url);
};
</script>

<style scoped>
.finder {
  width: 100%;
  min-width: 0;
}
.banner {
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: 8px;
  overflow: hidden;
  background: var(--color-menu-bg);
  cursor: pointer;
}
.banner img {
  display: block;
  width: 100%;
  height: clamp(88px, 24vh, 156px);
  object-fit: contain;
}
.finder :deep(.carousel) {
  margin-bottom: 18px;
}
.finder :deep(.carousel__slide + .carousel__slide) {
  padding-left: 6px;
}
.market-empty {
  margin-top: 24px;
  color: var(--color-text-desc);
}
</style>
