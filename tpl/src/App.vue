<template>
  <PluginList v-if="activation" :key="instance" :activation="activation" />
  <p v-else-if="unsupported" class="template-error" role="status">
    此插件功能暂不兼容。
  </p>
</template>

<script setup>
import { ref, shallowRef } from 'vue';
import PluginList from './views/List.vue';
import adaptVariableNaming from './compat/variableNaming';

const activation = shallowRef(null);
const instance = ref(0);
const unsupported = ref(false);

window.rubick.onPluginEnter((request, adapter) => {
  const { action, definition } =
    adapter === 'variable-naming'
      ? adaptVariableNaming(request, window.exports)
      : { action: request, definition: window.exports?.[request?.code] };
  instance.value += 1;
  activation.value = null;
  unsupported.value = false;
  if (definition?.mode === 'list') {
    // Keep the actual action payload. Vue Router drops params not declared in a path.
    activation.value = { action, args: definition.args || {} };
  } else if (
    definition?.mode === 'none' &&
    typeof definition.args?.enter === 'function'
  ) {
    window.rubick.setExpendHeight(60);
    definition.args.enter(action);
  } else {
    unsupported.value = true;
    window.rubick.setExpendHeight(120);
  }
});
</script>

<style>
body {
  margin: 0;
  font-family: system-ui, sans-serif;
}
.template-error {
  margin: 0;
  padding: 16px;
  color: #43434d;
}
.dark .template-error {
  color: #e8e8f0;
}
</style>
