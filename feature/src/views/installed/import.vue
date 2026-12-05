<template>
  <section
    class="import-page"
    aria-labelledby="import-title"
    :aria-busy="scanning || importing"
  >
    <header>
      <h1 id="import-title">
        {{ $t('feature.installed.importFromSoftware') }}
      </h1>
      <p>{{ $t('feature.installed.importIntro') }}</p>
    </header>

    <div class="source-row">
      <div>
        <span class="source-label">
          {{ $t('feature.installed.importSource') }}
        </span>
        <strong>uTools</strong>
      </div>
      <a-button
        size="small"
        :disabled="importing"
        :loading="scanning"
        @click="scan(true)"
      >
        <template #icon><ReloadOutlined /></template>
        {{ $t('feature.installed.rescan') }}
      </a-button>
    </div>
    <div class="compatibility-note" role="note">
      <WarningOutlined />
      <div>
        <strong>{{ $t('feature.installed.compatibilityTitle') }}</strong>
        <p>{{ $t('feature.installed.importTips') }}</p>
      </div>
    </div>
    <a-alert
      v-if="scanError || importError"
      type="error"
      show-icon
      :message="scanError || importError"
    />

    <p v-if="scanning && !candidates.length" class="empty" role="status">
      {{ $t('feature.installed.scanning') }}
    </p>
    <p v-else-if="!scanError && !candidates.length" class="empty">
      {{ $t('feature.installed.noSourcePlugins') }}
    </p>
    <template v-if="candidates.length">
      <fieldset class="candidates" :disabled="scanning || importing">
        <legend class="visually-hidden">
          {{ $t('feature.installed.detectedPlugins') }}
        </legend>
        <div class="selection-bar">
          <label class="check-label">
            <input
              type="checkbox"
              :checked="allSelected"
              :indeterminate="partSelected"
              :disabled="selectable.length === 0"
              @change="toggleAll"
            />
            <span>{{ $t('feature.installed.selectAll') }}</span>
          </label>
          <span class="selection-count" aria-live="polite">
            {{
              $t('feature.installed.selectionCount', {
                selected: selected.length,
                available: selectable.length,
              })
            }}
          </span>
        </div>
        <ul class="candidates-list">
          <li v-for="plugin in candidates" :key="plugin.id">
            <label
              class="candidate"
              :class="{ unavailable: !canSelect(plugin) }"
            >
              <input
                v-model="selected"
                type="checkbox"
                :value="plugin.id"
                :disabled="!canSelect(plugin)"
                :aria-label="plugin.status === 'reimport' ? plugin.name + ' — ' + $t('feature.installed.reimport') : plugin.name"
              />
              <span class="candidate-main">
                <span class="candidate-title">
                  <strong>{{ plugin.name }}</strong>
                  <small v-if="plugin.version">{{ plugin.version }}</small>
                </span>
                <span
                  v-if="plugin.description || plugin.reason"
                  class="candidate-info"
                >
                  {{ plugin.reason || plugin.description }}
                </span>
                <span
                  v-for="warning in plugin.warnings"
                  :key="warning"
                  class="candidate-warning"
                >
                  {{ warning }}
                </span>
              </span>
              <span
                v-if="plugin.status !== 'available'"
                class="candidate-status"
                :class="{ 'replace-status': plugin.status === 'reimport' }"
              >
                {{ $t(plugin.status === 'reimport' ? 'feature.installed.reimport' : 'feature.installed.unavailable') }}
              </span>
            </label>
          </li>
        </ul>
      </fieldset>
      <p v-if="reimportIds.length" class="reimport-note" role="status">
        {{ $t('feature.installed.reimportNote', { count: reimportIds.length }) }}
      </p>
      <div class="import-footer">
        <details v-if="result" class="import-result" open>
          <summary role="status">
            {{ $t('feature.installed.importSummary', counts) }}
          </summary>
          <p v-if="result.imported.length">
            {{ $t('feature.installed.imported') }}：{{
              result.imported.join('、')
            }}
          </p>
          <p v-if="result.reimported?.length">
            {{ $t('feature.installed.reimported') }}：{{ result.reimported.join('、') }}
          </p>
          <p v-if="result.skipped.length">
            {{ $t('feature.installed.skipped') }}：{{
              result.skipped.join('、')
            }}
          </p>
          <ul v-if="result.failed.length">
            <li v-for="item in result.failed" :key="item.name">
              {{ item.name }}：{{ item.reason }}
            </li>
          </ul>
        </details>
        <a-button
          type="primary"
          :disabled="!selected.length || scanning || !!scanError"
          :loading="importing"
          @click="importSelected"
        >
          {{ $t('feature.installed.importAction') }}
          <span v-if="selected.length">（{{ selected.length }}）</span>
        </a-button>
      </div>
    </template>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useStore } from 'vuex';
import { ReloadOutlined, WarningOutlined } from '@ant-design/icons-vue';

const store = useStore();
const candidates = ref([]);
const selected = ref([]);
const scanning = ref(false);
const importing = ref(false);
const scanError = ref('');
const importError = ref('');
const result = ref(null);
const canSelect = (plugin) => ['available', 'reimport'].includes(plugin.status);
const selectable = computed(() => candidates.value.filter(canSelect).map((plugin) => plugin.id));
const reimportIds = computed(() => candidates.value
  .filter((plugin) => plugin.status === 'reimport' && selected.value.includes(plugin.id))
  .map((plugin) => plugin.id)
);
const allSelected = computed(
  () =>
    !!selectable.value.length &&
    selected.value.length === selectable.value.length
);
const partSelected = computed(
  () => !!selected.value.length && !allSelected.value
);
const counts = computed(() => ({
  imported: result.value.imported.length + (result.value.reimported?.length || 0),
  skipped: result.value.skipped.length,
  failed: result.value.failed.length,
}));
const toggleAll = (event) => {
  selected.value = event.target.checked ? [...selectable.value] : [];
};

const scan = async (reset = false) => {
  if (scanning.value) return;
  scanning.value = true;
  scanError.value = '';
  if (reset) {
    selected.value = [];
    result.value = null;
    importError.value = '';
  }
  try {
    candidates.value = await window.market.scanUtoolsPlugins();
    const available = new Set(selectable.value);
    selected.value = selected.value.filter((id) => available.has(id));
  } catch (error) {
    scanError.value = error.message || String(error);
  } finally {
    scanning.value = false;
  }
};

const importSelected = async () => {
  if (
    !selected.value.length ||
    importing.value ||
    scanning.value ||
    scanError.value
  )
    return;
  importing.value = true;
  importError.value = '';
  result.value = null;
  try {
    result.value = await window.market.importFromUtools([...selected.value], reimportIds.value);
    selected.value = [];
    await store.dispatch('updateLocalPlugin');
    await scan();
  } catch (error) {
    importError.value = error.message || String(error);
  } finally {
    importing.value = false;
  }
};

onMounted(() => scan());
</script>

<style lang="less" scoped>
.import-page {
  display: grid;
  gap: 12px;
}
h1 {
  color: var(--color-text-primary);
  margin: 0 0 4px;
  font-size: 20px;
  font-weight: 650;
}
header p,
.compatibility-note p {
  margin: 0;
  color: var(--color-text-desc);
}
.source-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.source-row > div {
  display: flex;
  align-items: center;
  gap: 9px;
}
.source-label {
  color: var(--color-text-desc);
  font-size: 13px;
}
.compatibility-note {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 12px;
  border: 1px solid var(--color-warning-border);
  border-radius: 8px;
  background: var(--color-warning-bg);
}
.compatibility-note .anticon {
  margin-top: 3px;
  color: var(--color-warning-text);
}
.compatibility-note p {
  margin-top: 2px;
  font-size: 13px;
}
.empty {
  padding: 26px 0;
  color: var(--color-text-desc);
  text-align: center;
}
.candidates {
  padding: 0;
  margin: 0;
  min-width: 0;
  border: 1px solid var(--color-border-light);
  border-radius: 8px;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.selection-bar,
.candidate {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
}
.selection-bar {
  justify-content: space-between;
  background: var(--color-menu-bg);
  border-radius: 8px 8px 0 0;
}
.check-label {
  display: flex;
  align-items: center;
  gap: 9px;
}
.selection-count,
.candidate-status {
  font-size: 12px;
  color: var(--color-text-desc);
  flex-shrink: 0;
}
.selection-count {
  font-variant-numeric: tabular-nums;
}
.candidates-list {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: clamp(130px, 37vh, 280px);
  overflow: auto;
}
.candidates-list li {
  border-top: 1px solid var(--color-border-light);
}
.candidate {
  min-height: 46px;
  cursor: pointer;
}
.candidate:hover:not(.unavailable),
.candidate:focus-within:not(.unavailable) {
  background: var(--color-menu-bg);
}
.candidate.unavailable {
  cursor: default;
}
.candidate-main {
  flex: 1;
  min-width: 0;
  display: grid;
}
.candidate-title {
  display: flex;
  align-items: baseline;
  min-width: 0;
  flex-wrap: wrap;
  gap: 0 8px;
}
.candidate-title strong {
  overflow-wrap: anywhere;
  font-size: 13px;
  font-weight: 600;
}
.candidate-title small,
.candidate-info {
  font-size: 12px;
  color: var(--color-text-desc);
  overflow-wrap: anywhere;
}
.candidate-warning,
.replace-status,
.reimport-note {
  font-size: 12px;
  color: var(--color-warning-text);
}
.reimport-note {
  margin: 0;
}
input[type='checkbox'] {
  width: 15px;
  height: 15px;
  flex: 0 0 auto;
  accent-color: var(--ant-primary-color);
}
input[type='checkbox']:focus-visible {
  outline: 2px solid var(--ant-primary-color);
  outline-offset: 2px;
}
.import-footer {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 10px;
}
.import-footer .ant-btn {
  flex-shrink: 0;
}
.import-result {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.import-result summary {
  cursor: pointer;
}
.import-result p {
  margin: 3px 0 0;
  color: var(--color-text-desc);
}
.import-result ul {
  margin: 3px 0 0;
  padding-left: 18px;
}
@media (max-width: 570px) {
  .import-footer {
    flex-wrap: wrap;
  }
  .import-result {
    flex-basis: 100%;
  }
}
</style>
