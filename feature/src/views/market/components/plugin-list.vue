<template>
  <section class="panel-item">
    <h2 v-if="title">{{ title }}</h2>
    <ul class="catalog-list">
      <li
        v-for="item in list.filter(Boolean)"
        :key="item.name"
        class="catalog-item"
      >
        <button type="button" class="catalog-detail" @click="showDetail(item)">
          <PluginIcon :src="item.logo" />
          <span class="catalog-copy">
            <strong :title="item.pluginName">{{ item.pluginName }}</strong>
            <span :title="item.description">{{ item.description }}</span>
          </span>
        </button>
        <a-button
          v-if="item.isdownload"
          class="catalog-action"
          type="text"
          size="small"
          :title="$t('feature.market.open')"
          :aria-label="item.pluginName + ' · ' + $t('feature.market.open')"
          @click="showInstalled(item)"
        >
          <SelectOutlined />
        </a-button>
        <a-button
          v-else
          class="catalog-action"
          type="text"
          size="small"
          :title="$t('feature.market.install')"
          :aria-label="item.pluginName + ' · ' + $t('feature.market.install')"
          :loading="item.isloading"
          @click="downloadPlugin(item)"
        >
          <CloudDownloadOutlined />
        </a-button>
      </li>
    </ul>
    <a-drawer
      v-if="detail"
      placement="right"
      width="77%"
      :title="detail.pluginName"
      :visible="!!detail"
      class="plugin-info"
      @close="closeDetail"
    >
      <div class="drawer-meta">
        <PluginIcon :src="detail.logo" />
        <p>{{ detail.description }}</p>
        <a-button v-if="detail.isdownload" @click="showInstalled(detail)">
          {{ $t('feature.market.open') }}
        </a-button>
        <a-button
          v-else
          type="primary"
          :loading="detail.isloading"
          @click="downloadPlugin(detail)"
        >
          {{ $t('feature.market.install') }}
        </a-button>
      </div>
      <a-skeleton v-if="detailLoading" active />
      <!-- MarkdownIt disables raw HTML in the remote documentation. -->
      <div v-else-if="content" class="home-page-container" v-html="content" />
    </a-drawer>
  </section>
</template>

<script setup>
import { CloudDownloadOutlined, SelectOutlined } from '@ant-design/icons-vue';
import { defineProps, ref, computed } from 'vue';
import { useStore } from 'vuex';
import { message } from 'ant-design-vue';
import MarkdownIt from 'markdown-it';
import { useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import request from '@/assets/request/index';
import PluginIcon from '@/components/PluginIcon.vue';

const { t } = useI18n();
const store = useStore();
const router = useRouter();
const props = defineProps({
  list: { type: Array, default: () => [] },
  title: String,
});
const detailName = ref('');
const detail = computed(
  () =>
    detailName.value &&
    props.list.find((item) => item?.name === detailName.value)
);
const detailLoading = ref(false);
const markdown = new MarkdownIt();
const content = ref('');
let detailRequest = 0;

const downloadPlugin = async (plugin) => {
  if (plugin.isloading) return;
  store.dispatch('startDownload', plugin.name);
  try {
    await window.market.downloadPlugin(JSON.parse(JSON.stringify(plugin)));
    message.success(
      t('feature.dev.installSuccess', { pluginName: plugin.pluginName })
    );
  } catch {
    message.error(t('feature.market.installFailed'));
  } finally {
    store.dispatch('finishDownload', plugin.name);
  }
};

const showDetail = async (item) => {
  const revision = ++detailRequest;
  detailName.value = item.name;
  content.value = '';
  detailLoading.value = !!item.homePage;
  if (!item.homePage) return;
  try {
    const doc = await request.getPluginDetail(item.homePage);
    if (detailRequest === revision && typeof doc === 'string')
      content.value = markdown.render(doc);
  } catch {
    /* The title, description and install action work without a README. */
  } finally {
    if (detailRequest === revision) detailLoading.value = false;
  }
};
const closeDetail = () => {
  detailRequest += 1;
  detailName.value = '';
};
const showInstalled = (item) => {
  closeDetail();
  router.push({ name: 'plugin', params: { plugin: item.name } });
};
</script>

<style lang="less" scoped>
.panel-item {
  margin-bottom: 16px;
}
h2 {
  margin: 0 0 6px;
  font-size: 14px;
  font-weight: 650;
  color: var(--color-text-primary);
}
.catalog-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 14px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.catalog-item {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  border-bottom: 1px solid var(--color-border-light);
}
.catalog-detail {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 9px 4px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--color-text-primary);
  text-align: left;
  cursor: pointer;
  --plugin-icon-size: 35px;
}
.catalog-detail:hover,
.catalog-action:hover {
  background: var(--color-menu-bg);
}
.catalog-detail:focus-visible {
  outline: 2px solid var(--ant-primary-color);
  outline-offset: -2px;
}
.catalog-copy {
  display: grid;
  min-width: 0;
}
.catalog-copy strong,
.catalog-copy span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.catalog-copy strong {
  font-weight: 600;
}
.catalog-copy span {
  color: var(--color-text-desc);
  font-size: 12px;
}
.catalog-action {
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  padding: 0;
  color: var(--ant-primary-color);
  font-size: 15px;
}
.drawer-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
  --plugin-icon-size: 38px;
}
.drawer-meta p {
  flex: 1;
  min-width: 130px;
  margin: 0;
}
.home-page-container :deep(img) {
  max-width: 100%;
}
@media (max-width: 580px) {
  .catalog-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

<style lang="less">
.plugin-info {
  .ant-drawer-content,
  .ant-drawer-header {
    background: var(--color-body-bg);
    color: var(--color-text-content);
  }
  .ant-drawer-title,
  .ant-drawer-close {
    color: var(--color-text-primary);
  }
  .ant-drawer-header {
    border-bottom-color: var(--color-border-light);
  }
}
</style>
