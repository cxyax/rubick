import { computed, ref, watch } from 'vue';
import debounce from 'lodash.debounce';
import { ipcRenderer } from 'electron';
import { getGlobal } from '@electron/remote';
import {
  bestNameMatch,
  compareSearchResults,
  matchName,
  NameMatch,
  SearchRank,
} from '@/common/utils/launcherSearch';
import {
  commandLabel,
  matchesTextCommand,
} from '@/common/utils/pluginCommands';
import { isFolderPath } from '@/common/utils/folderInput';
import type { ResultCategory } from '@/common/utils/launcherCategories';
import { folderOption } from './goToFolder';
import pluginClickEvent from './pluginClickEvent';
import useFocus from './clipboardWatch';

interface LauncherAction {
  name: string;
  click: () => void;
}
type RankedAction = LauncherAction & { rank: SearchRank; resultCategory: ResultCategory };

const optionsManager = ({
  searchValue,
  appList,
  openPlugin,
  currentPlugin,
}) => {
  const optionsRef = ref<LauncherAction[]>([]);
  const resolvedQuery = ref('');
  const resolvedText = ref('');
  const setOptionsRef = (options: LauncherAction[]) => {
    optionsRef.value = options;
  };
  const context = useFocus({ currentPlugin, searchValue, openPlugin, setOptionsRef });
  const { clipboardFile, clipboardText } = context;

  // 全局快捷键
  ipcRenderer.on('global-short-key', (e, msg) => {
    const options = getOptionsFromSearchValue(msg, true);
    options[0]?.click();
  });

  const pluginOption = (plugin, fe, cmd, payload: string, hit?: NameMatch) => {
    const name = commandLabel(cmd);
    const option = {
      name,
      value: 'plugin',
      icon: plugin.logo,
      desc: fe.explain,
      type: plugin.pluginType,
      resultCategory: 'plugin' as const,
      match: hit?.match,
      rank: hit?.rank ?? SearchRank.Handler,
      click: () => pluginClickEvent({
        plugin,
        fe,
        cmd,
        ext: typeof cmd !== 'string' ? { code: fe.code, type: cmd.type, payload } : null,
        openPlugin,
        option,
      }),
    };
    return option;
  };

  const getOptionsFromSearchValue = (value, strict = false) => {
    const localPlugins = getGlobal('LOCAL_PLUGINS').getLocalPlugins();
    const options: RankedAction[] = [];
    const query = String(value);
    if (!query.trim()) return options;
    if (isFolderPath(query)) options.push(folderOption(query));
    for (const plugin of localPlugins) {
      for (const fe of plugin.features || []) {
        if (fe.platform?.length && !fe.platform.includes(process.platform)) continue;
        for (const cmd of fe.cmds || []) {
          const keyword = typeof cmd === 'string';
          if (!keyword && (strict || !matchesTextCommand(cmd, query))) continue;
          const hit = matchName(commandLabel(cmd), query);
          if (!keyword || hit) options.push(pluginOption(plugin, fe, cmd, query, hit));
        }
      }
    }
    const seen = new Set();
    for (const app of appList.value || []) {
      if (seen.has(app)) continue;
      seen.add(app);
      const hit = bestNameMatch(app.keyWords || [app.name], query);
      if (!hit) continue;
      const option = {
        ...app,
        ...hit,
        // Local targets can finish their one-time stat after the search resolves.
        get resultCategory(): ResultCategory {
          return app.resultCategory ?? 'app';
        },
        click: () => openPlugin(app, option),
      };
      options.push(option);
    }
    return options.sort(compareSearchResults);
  };

  const getTextHandlers = (text: string, query: string) => {
    const options: RankedAction[] = [];
    const matches = (...labels: string[]) =>
      !query || labels.some((label) => matchName(label, query));
    if (isFolderPath(text) && matches('前往文件夹', 'Go to Folder')) options.push(folderOption(text));
    for (const plugin of getGlobal('LOCAL_PLUGINS').getLocalPlugins()) {
      for (const fe of plugin.features || []) {
        if (fe.platform?.length && !fe.platform.includes(process.platform)) continue;
        const cmds = fe.cmds || [];
        const featureMatch = matches(plugin.pluginName, fe.explain, ...cmds.filter((cmd) => typeof cmd === 'string'));
        for (const cmd of cmds) {
          if (typeof cmd === 'string' || !matchesTextCommand(cmd, text)) continue;
          const hit = matchName(commandLabel(cmd), query);
          if (featureMatch || hit) options.push(pluginOption(plugin, fe, cmd, text, hit));
        }
      }
    }
    return options.sort(compareSearchResults);
  };

  const applySearch = (value: string, text: string) => {
    if (currentPlugin.value.name || clipboardFile.value.length) return;
    optionsRef.value = text ? getTextHandlers(text, value.trim()) : value ? getOptionsFromSearchValue(value) : [];
    resolvedQuery.value = value;
    resolvedText.value = text;
  };
  const search = debounce(applySearch, 100);
  watch(appList, () => {
    if (searchValue.value && !clipboardText.value) search(searchValue.value, '');
  });
  watch([searchValue, clipboardText, clipboardFile], ([value, text], [, previousText]) => {
    search.cancel();
    if (text !== previousText || !value) applySearch(value, text);
    else search(value, text);
  });
  ipcRenderer.on('launcher:features-changed', () => {
    search.cancel();
    applySearch(searchValue.value, clipboardText.value);
  });

  return {
    ...context,
    setOptionsRef,
    options: optionsRef,
    resultsCurrent: computed(() => !!clipboardFile.value.length ||
      (resolvedQuery.value === searchValue.value && resolvedText.value === clipboardText.value)),
  };
};

export default optionsManager;
