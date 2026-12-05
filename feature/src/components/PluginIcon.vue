<template>
  <span class="plugin-icon" aria-hidden="true">
    <img v-if="src && src !== failed" :src="src" alt="" @error="failed = src" />
    <AppstoreOutlined v-else />
  </span>
</template>

<script setup>
import { defineProps, ref } from 'vue';
import { AppstoreOutlined } from '@ant-design/icons-vue';

defineProps({ src: String });
const failed = ref('');
</script>

<style scoped>
.plugin-icon {
  display: inline-grid;
  place-items: center;
  width: var(--plugin-icon-size, 25px);
  height: var(--plugin-icon-size, 25px);
  flex: 0 0 auto;
  border-radius: 6px;
  overflow: hidden;
  background: var(--color-list-hover);
  color: var(--color-text-desc);
}
.plugin-icon img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
