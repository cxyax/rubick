/** 管理 Rubick 已安装插件的登记、更新、卸载与外部插件导入。 */
import path from 'path';
import fs from 'fs';
import { shell } from 'electron';
import { PluginHandler } from '@/core';
import { PLUGIN_INSTALL_DIR as baseDir } from '@/common/constans/main';
import API from '@/main/common/api';
import {
  importFromUtools,
  removeImportedUtoolsPlugin,
  scanUtoolsPlugins,
} from './importUtools';
import {
  getUtoolsPluginFolder,
  resolvePluginResource,
} from './pluginResources';

import { retainDynamicFeatures } from './quickLaunch';

const configPath = path.join(baseDir, './rubick-local-plugin.json');

function writeRegistry(entries) {
  const pending = configPath + '.tmp';
  try {
    fs.writeFileSync(pending, JSON.stringify(entries));
    fs.renameSync(pending, configPath);
  } catch (error) {
    try { fs.rmSync(pending, { force: true }); } catch { /* Keep the original error. */ }
    throw error;
  }
  global.LOCAL_PLUGINS.PLUGINS = entries;
}

function saveImportedPlugin(plugin, replacing: boolean) {
  const entries = global.LOCAL_PLUGINS.getLocalPlugins();
  const existing = entries.find((entry) => entry.name === plugin.name);
  if (replacing ? existing?.source !== 'utools' || existing.sourcePluginName !== plugin.sourcePluginName : !!existing) {
    throw new Error('Rubick 的安装状态已变化，请重新扫描');
  }
  if (replacing) {
    const updated = {
      ...plugin,
      features: retainDynamicFeatures(plugin.features, existing.features),
    };
    writeRegistry(entries.map((entry) => entry.name === plugin.name ? updated : entry));
  } else {
    writeRegistry([plugin, ...entries]);
  }
}

let registry;
let pluginInstance;
(async () => {
  try {
    const res = await API.dbGet({
      data: {
        id: 'rubick-localhost-config',
      },
    });

    registry = res && res.data.register;
    pluginInstance = new PluginHandler({
      baseDir,
      registry,
    });
  } catch (e) {
    pluginInstance = new PluginHandler({
      baseDir,
      registry,
    });
  }
})();

global.LOCAL_PLUGINS = {
  PLUGINS: [],
  async downloadPlugin(plugin) {
    await pluginInstance.install([plugin.name], { isDev: plugin.isDev });
    if (plugin.isDev) {
      // 获取 dev 插件信息
      const pluginPath = path.resolve(baseDir, 'node_modules', plugin.name);
      const pluginInfo = JSON.parse(
        fs.readFileSync(path.join(pluginPath, './package.json'), 'utf8')
      );
      plugin = {
        ...plugin,
        ...pluginInfo,
      };
    }
    global.LOCAL_PLUGINS.addPlugin(plugin);
    return global.LOCAL_PLUGINS.PLUGINS;
  },
  refreshPlugin(plugin) {
    // 获取 dev 插件信息
    const pluginPath = path.resolve(baseDir, 'node_modules', plugin.name);
    const pluginInfo = JSON.parse(
      fs.readFileSync(path.join(pluginPath, './package.json'), 'utf8')
    );
    plugin = {
      ...plugin,
      ...pluginInfo,
    };
    // 刷新
    let currentPlugins = global.LOCAL_PLUGINS.getLocalPlugins();

    currentPlugins = currentPlugins.map((p) => {
      if (p.name === plugin.name) {
        return plugin;
      }
      return p;
    });

    // 存入
    global.LOCAL_PLUGINS.PLUGINS = currentPlugins;
    fs.writeFileSync(configPath, JSON.stringify(currentPlugins));
    return global.LOCAL_PLUGINS.PLUGINS;
  },
  getLocalPlugins() {
    try {
      if (!global.LOCAL_PLUGINS.PLUGINS.length) {
        global.LOCAL_PLUGINS.PLUGINS = JSON.parse(
          fs.readFileSync(configPath, 'utf-8')
        );
      }
      return global.LOCAL_PLUGINS.PLUGINS;
    } catch (e) {
      global.LOCAL_PLUGINS.PLUGINS = [];
      return global.LOCAL_PLUGINS.PLUGINS;
    }
  },
  addPlugin(plugin) {
    let has = false;
    const currentPlugins = global.LOCAL_PLUGINS.getLocalPlugins();
    currentPlugins.some((p) => {
      has = p.name === plugin.name;
      return has;
    });
    if (!has) {
      const nextPlugins = [plugin, ...currentPlugins];
      fs.writeFileSync(configPath, JSON.stringify(nextPlugins));
      global.LOCAL_PLUGINS.PLUGINS = nextPlugins;
    }
  },
  updatePlugin(plugin) {
    writeRegistry(global.LOCAL_PLUGINS.getLocalPlugins().map(
      (origin) => origin.name === plugin.name ? plugin : origin
    ));
  },
  scanUtoolsPlugins,
  async importFromUtools(ids: string[], reimportIds?: string[]) {
    return importFromUtools(ids, saveImportedPlugin, reimportIds, (name) =>
      API.isPluginRunning(name)
    );
  },
  async openPluginFolder(name: string) {
    const plugin = global.LOCAL_PLUGINS.getLocalPlugins().find(
      (item) => item.name === name
    );
    if (!plugin) throw new Error('插件未安装');
    const folder =
      plugin.source === 'utools'
        ? getUtoolsPluginFolder(baseDir, name)
        : resolvePluginResource(path.join(baseDir, 'node_modules'), name);
    if (!(await fs.promises.stat(folder).catch(() => null))?.isDirectory()) {
      throw new Error('未找到插件文件夹');
    }
    return shell.openPath(folder);
  },
  async deletePlugin(plugin) {
    if (plugin.source === 'utools') {
      // 外部插件副本由 Rubick 管理，不交给 npm 卸载。
      await removeImportedUtoolsPlugin(plugin.name);
    } else {
      await pluginInstance.uninstall([plugin.name], { isDev: plugin.isDev });
    }
    global.LOCAL_PLUGINS.PLUGINS = global.LOCAL_PLUGINS.PLUGINS.filter(
      (p) => plugin.name !== p.name
    );
    fs.writeFileSync(configPath, JSON.stringify(global.LOCAL_PLUGINS.PLUGINS));
    return global.LOCAL_PLUGINS.PLUGINS;
  },
};
