<template>
  <section class="settings-section">
    <h2 class="settings-section-title">{{ title }}</h2>
    <div class="settings-section-body">
      <p v-if="description" class="settings-help">{{ description }}</p>
      <slot />
    </div>
  </section>
</template>

<script setup>
import { defineProps } from 'vue';

defineProps({
  title: { type: String, required: true },
  description: String,
});
</script>
