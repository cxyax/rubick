<template>
  <div :class="['settings-row', { 'settings-row-field': field }]">
    <div class="settings-row-label">
      <slot name="icon" />
      <div class="settings-row-copy">
        <component
          :is="forId ? 'label' : 'span'"
          :for="forId"
          class="settings-label"
        >
          {{ label }}
        </component>
        <p v-if="description" class="settings-help">{{ description }}</p>
        <slot name="detail" />
      </div>
    </div>
    <div v-if="$slots.default" class="settings-control">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { defineProps } from 'vue';

defineProps({
  label: { type: String, required: true },
  description: String,
  forId: String,
  field: Boolean,
});
</script>
