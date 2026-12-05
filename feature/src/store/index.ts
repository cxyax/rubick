import { createStore } from 'vuex';
import request from '@/assets/request';

const LOCAL_PLUGIN_JSON = 'localPluginJson';
const installed = (): Market.Plugin[] => window.market.getLocalPlugins();
const installedFlags = (
  plugins: Market.Plugin[],
  localPlugins: Market.Plugin[]
) => {
  const names = new Set(localPlugins.map((plugin) => plugin.name));
  return plugins.map((plugin) => ({
    ...plugin,
    isdownload: names.has(plugin.name),
  }));
};

export default createStore({
  state: {
    totalPlugins: [] as Market.Plugin[],
    localPlugins: [] as Market.Plugin[],
    searchValue: '',
    marketStatus: 'loading',
  },
  getters: {
    installedPlugins: (state) =>
      state.localPlugins.filter(
        (plugin) => plugin.name !== 'rubick-system-feature'
      ),
  },
  mutations: {
    commonUpdate(state: any, payload) {
      Object.assign(state, payload);
    },
    setSearchValue(state, value) {
      state.searchValue = value;
    },
  },
  actions: {
    async saveLocalPlugins({ dispatch }, plugins) {
      window.rubick.db.remove(LOCAL_PLUGIN_JSON);
      window.rubick.db.put({
        _id: LOCAL_PLUGIN_JSON,
        data: JSON.stringify(plugins),
      });
      await dispatch('init');
    },
    async deleteLocalPlugins({ dispatch }) {
      window.rubick.db.remove(LOCAL_PLUGIN_JSON);
      await dispatch('init');
    },
    async init({ commit }) {
      // The installed library is local and must render even when the market is offline.
      commit('commonUpdate', {
        localPlugins: installed(),
        marketStatus: 'loading',
      });
      try {
        const remote = await request.getTotalPlugins();
        if (!Array.isArray(remote))
          throw new Error('Unexpected market response');
        const saved = window.rubick.db.get(LOCAL_PLUGIN_JSON);
        const custom = JSON.parse(saved?.data || '[]');
        const localPlugins = installed();
        const totalPlugins = installedFlags(
          remote.concat(custom),
          localPlugins
        );
        commit('commonUpdate', {
          localPlugins,
          totalPlugins,
          marketStatus: 'ready',
        });
      } catch {
        commit('commonUpdate', { marketStatus: 'error' });
      }
    },
    startDownload({ commit, state }, name) {
      commit('commonUpdate', {
        totalPlugins: state.totalPlugins.map((plugin) =>
          plugin.name === name ? { ...plugin, isloading: true } : plugin
        ),
      });
    },
    finishDownload({ commit, state }, name) {
      const localPlugins = installed();
      const totalPlugins = installedFlags(state.totalPlugins, localPlugins).map(
        (plugin) =>
          plugin.name === name ? { ...plugin, isloading: false } : plugin
      );
      commit('commonUpdate', { localPlugins, totalPlugins });
    },
    updateLocalPlugin({ commit, state }) {
      const localPlugins = installed();
      commit('commonUpdate', {
        localPlugins,
        totalPlugins: installedFlags(state.totalPlugins, localPlugins),
      });
    },
  },
});
