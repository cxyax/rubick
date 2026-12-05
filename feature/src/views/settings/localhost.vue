<template>
  <SettingsSection
    :title="$t('feature.settings.intranet.source')"
    :description="$t('feature.settings.intranet.tips')"
  >
    <a-form class="settings-form" name="intranet-settings" :model="formState" :rules="rules">
      <a-form-item :label="$t('feature.settings.intranet.npmMirror')" name="register">
        <a-input v-model:value="formState.register" placeholder="https://registry.npmmirror.com" />
      </a-form-item>
      <a-form-item :label="$t('feature.settings.intranet.dbUrl')" name="database">
        <a-input
          v-model:value="formState.database"
          placeholder="https://gitee.com/monkeyWang/rubickdatabase/raw/master"
        />
      </a-form-item>
      <a-form-item :label="$t('feature.settings.intranet.accessToken')" name="access_token">
        <a-input-password
          v-model:value="formState.access_token"
          :placeholder="$t('feature.settings.intranet.placeholder')"
        />
      </a-form-item>
      <div class="settings-actions">
        <a-button @click="resetForm">{{ $t('feature.settings.intranet.reset') }}</a-button>
        <a-button type="primary" @click="submit">{{ $t('feature.settings.actions.save') }}</a-button>
      </div>
    </a-form>
  </SettingsSection>
</template>
<script lang="ts" setup>
import { ref, toRaw } from 'vue';
import { message } from 'ant-design-vue';
import { useI18n } from 'vue-i18n';
import SettingsSection from './SettingsSection.vue';

const { t } = useI18n();

let _rev: any;

let defaultConfig = {
  register: 'https://registry.npmmirror.com',
  database: 'https://gitee.com/monkeyWang/rubickdatabase/raw/master',
  access_token: '',
};

try {
  const dbdata = window.rubick.db.get('rubick-localhost-config');
  defaultConfig = dbdata.data;
  _rev = dbdata._rev;
} catch (e) {
  // ignore
}

const formState = ref(JSON.parse(JSON.stringify(defaultConfig)));

const rules = {
  register: [{ required: true, trigger: 'change' }],
  database: [{ required: true, trigger: 'change' }],
};
const resetForm = () => {
  formState.value = {
    register: 'https://registry.npmmirror.com',
    database: 'https://gitee.com/monkeyWang/rubickdatabase/raw/master',
    access_token: '',
  };
};

const submit = () => {
  const changeData: any = {
    _id: 'rubick-localhost-config',
    data: toRaw(formState.value),
  };

  if (_rev) {
    changeData._rev = _rev;
  }

  window.rubick.db.put(changeData);
  message.success(t('feature.settings.intranet.saved'));
};
</script>
