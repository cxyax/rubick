import { shallowRef } from 'vue';

const LOCAL_CONFIG_KEY = 'rubick-local-config';

const localConfig = {
  getConfig() {
    const data: any = window.rubick.db.get(LOCAL_CONFIG_KEY) || {};
    return data.data;
  },

  setConfig(data) {
    const localConfig: any = window.rubick.db.get(LOCAL_CONFIG_KEY) || {};
    window.rubick.db.put({
      _id: LOCAL_CONFIG_KEY,
      _rev: localConfig._rev,
      data: {
        ...localConfig.data,
        ...data,
      },
    });
  },
};

export const launcherConfig = shallowRef(localConfig.getConfig());
export const refreshLauncherConfig = () => {
  launcherConfig.value = localConfig.getConfig();
};

export default localConfig;
