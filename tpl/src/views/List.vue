<template>
  <div class="template-options" ref="container" aria-label="插件结果">
    <button
      v-for="(item, index) in items"
      :key="index"
      type="button"
      :class="['template-option', { active: current === index }]"
      @mousemove="current = index"
      @click="select(item)"
    >
      <img v-if="item.icon" class="icon" :src="item.icon" alt="" />
      <span class="content">
        <span class="title">{{ item.title }}</span>
        <span v-if="item.description" class="description">
          {{ item.description }}
        </span>
      </span>
    </button>
  </div>
</template>

<script setup>
import {
  defineProps,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';

const props = defineProps({ activation: { type: Object, required: true } });
const items = ref([]);
const current = ref(0);
const container = ref(null);
let revision = 0;

const update = (kind, query) => {
  const { action, args } = props.activation;
  if (typeof args[kind] !== 'function') return;
  const request = ++revision;
  const done = (result) => {
    if (request !== revision) return;
    items.value = Array.isArray(result) ? result.filter(Boolean) : [];
    current.value = 0;
    if (container.value) container.value.scrollTop = 0;
  };
  const result =
    kind === 'enter'
      ? args.enter(action, done)
      : args.search(action, query, done);
  if (Array.isArray(result)) done(result);
  else if (result && typeof result.then === 'function') {
    result
      .then((value) => {
        if (Array.isArray(value)) done(value);
      })
      .catch(() => done([]));
  }
};

const select = (item) => {
  const { action, args } = props.activation;
  if (item && typeof args.select === 'function') args.select(action, item);
};

const onKey = (event) => {
  if (event.code === 'Enter') select(items.value[current.value]);
  const delta =
    event.code === 'ArrowDown' ? 1 : event.code === 'ArrowUp' ? -1 : 0;
  if (!delta || !items.value.length) return;
  event.preventDefault();
  current.value = Math.max(
    0,
    Math.min(items.value.length - 1, current.value + delta)
  );
  nextTick(() =>
    container.value?.children[current.value]?.scrollIntoView({
      block: 'nearest',
    })
  );
};

const resize = () =>
  window.rubick.setExpendHeight(60 + Math.min(items.value.length, 8) * 54);
watch(items, resize);
onMounted(() => {
  resize();
  update('enter');
  if (typeof props.activation.args.search === 'function') {
    const { placeholder } = props.activation.args;
    window.rubick.setSubInput(
      ({ text }) => update('search', text),
      typeof placeholder === 'string' ? placeholder : '搜索'
    );
  }
  window.addEventListener('keydown', onKey);
});
onBeforeUnmount(() => {
  revision += 1;
  window.removeEventListener('keydown', onKey);
});
</script>

<style scoped>
.template-options {
  height: 100vh;
  overflow: auto;
  color: #24242c;
}
.template-option {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  height: 54px;
  padding: 0 16px;
  text-align: left;
  color: inherit;
  font: inherit;
  background: transparent;
  border: none;
  cursor: pointer;
}
.icon {
  width: 28px;
  height: 28px;
  object-fit: contain;
}
.content {
  min-width: 0;
}
.title,
.description {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.description {
  font-size: 12px;
  color: #666672;
}
.active {
  background: #eeeef3;
}
.dark .template-options {
  color: #e8e8f0;
  color-scheme: dark;
}
.dark .description {
  color: #b3b3c5;
}
.dark .active {
  background: #2c2f3b;
}
</style>
