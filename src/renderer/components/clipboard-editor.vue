<template>
  <section
    id="launcher-clipboard-editor"
    class="clipboard-editor"
    aria-labelledby="clipboard-editor-title"
    @keydown="onKeydown"
    @mousedown.stop
  >
    <h2 id="clipboard-editor-title">{{ copy.title }}</h2>
    <textarea ref="field" v-model="draft" aria-labelledby="clipboard-editor-title" spellcheck="false" />
    <footer>
      <button type="button" class="remove-text" @click="emit('save', '')">{{ copy.remove }}</button>
      <button type="button" @click="emit('cancel')">{{ copy.cancel }}</button>
      <button type="button" class="apply-text" @click="emit('save', draft)">{{ copy.apply }}</button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, defineEmits, defineProps, onMounted, ref } from 'vue';
import { launcherConfig } from '../confOp';

const props = defineProps({ text: { type: String, required: true } });
const emit = defineEmits(['cancel', 'save']);
const field = ref<HTMLTextAreaElement>();
const draft = ref(props.text);
const copy = computed(() => launcherConfig.value.perf.common.lang === 'en-US'
  ? { title: 'Clipboard text', remove: 'Remove text', cancel: 'Cancel', apply: 'Apply' }
  : { title: '剪贴板文本', remove: '移除文本', cancel: '取消', apply: '应用' }
);
onMounted(() => field.value?.focus());
const onKeydown = (event: KeyboardEvent) => {
  if (event.isComposing) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    emit('cancel');
  } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    emit('save', draft.value);
  }
};
</script>

<style scoped>
.clipboard-editor {
  position: absolute;
  inset: 60px 0 0;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid var(--color-border-light);
  color: var(--color-text-primary);
  background: var(--color-body-bg);
  -webkit-app-region: no-drag;
}
h2 {
  margin: 0;
  color: inherit;
  font-size: 14px;
  font-weight: 600;
}
textarea {
  width: 100%;
  min-width: 0;
  resize: none;
  padding: 8px 10px;
  border: 1px solid var(--color-border-light);
  border-radius: 6px;
  background: var(--color-list-hover);
  color: inherit;
  font: inherit;
  line-height: 1.5;
  caret-color: var(--ant-primary-color);
}
textarea:focus-visible {
  outline: 1px solid var(--ant-primary-color);
  outline-offset: 1px;
}
footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
footer button {
  height: 32px;
  padding-inline: 13px;
  border: 1px solid var(--color-border-light);
  border-radius: 6px;
  background: var(--color-menu-bg);
  color: var(--color-text-primary);
  font: inherit;
  cursor: pointer;
}
footer button:hover {
  background: var(--color-list-hover);
}
footer button:focus-visible {
  outline: 2px solid var(--ant-primary-color);
  outline-offset: 2px;
}
footer .remove-text {
  margin-inline-end: auto;
  padding-inline: 8px;
  border-color: transparent;
  background: transparent;
  color: var(--color-text-desc);
}
footer .remove-text:hover {
  background: var(--color-list-hover);
  color: var(--color-text-primary);
}
footer .apply-text {
  border-color: transparent;
  background: #a93e72;
  background: color-mix(in srgb, var(--ant-primary-color) 63%, #28162f);
  color: white;
}
footer .apply-text:hover {
  filter: brightness(1.08);
}
</style>
