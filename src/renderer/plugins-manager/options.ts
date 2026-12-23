/**
 * @module 汇总启动器的应用、插件和内置操作，统一处理输入检索与剪贴板指令筛选。
 * 插件的可用指令由本地注册表提供，执行时沿用原始指令和文本载荷。
 */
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
import { webPageOption } from './openWebPage';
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

  /** 为匹配到的指令设置优先级，并在翻译结果中标明提供功能的插件。 */
  const pluginOption = (plugin, fe, cmd, payload: string, hit?: NameMatch) => {
    const name = commandLabel(cmd);
    const translation = /翻[译譯]|互[译譯]|\btranslat(?:e|ion|or)\b/i.test(name);
    let rank = hit?.rank ?? SearchRank.Handler;
    let desc = fe.explain;
    if (translation) {
      // 普通文本优先交给翻译处理，同名精确匹配则优先展示能接收原文的插件。
      if (!hit) rank = SearchRank.Translation;
      if (rank === SearchRank.Exact && fe.cmds.some((item) =>
        typeof item !== 'string' && matchesTextCommand(item, payload)
      )) rank = SearchRank.TranslationExact;
      if (plugin.pluginName && !desc?.includes(plugin.pluginName)) {
        desc = [plugin.pluginName, desc].filter(Boolean).join(' · ');
      }
    }
    const option = {
      name,
      value: 'plugin',
      icon: plugin.logo,
      desc,
      type: plugin.pluginType,
      resultCategory: 'plugin' as const,
      match: hit?.match,
      rank,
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

  /** 直接输入时按原文检索，有剪贴板标签时只用搜索框内容筛选能处理该原文的操作。 */
  const getOptionsFromSearchValue = (value, strict = false, text = '') => {
    const options: RankedAction[] = [];
    const query = String(value).trim();
    const payload = text || String(value);
    if (!payload.trim()) return options;
    /** 剪贴板模式可按操作名称、插件名称或功能说明缩小结果范围。 */
    const matches = (...labels: string[]) =>
      !text || !query || labels.some((label) => matchName(label, query));
    if (isFolderPath(payload) && matches('前往文件夹', 'Go to Folder')) {
      options.push(folderOption(payload));
    }
    // 全局快捷键会自动执行首项，网页仅在用户主动选择搜索结果时打开。
    if (!strict && matches('打开网页', '默认浏览器', '网址', 'Open in Browser', 'URL')) {
      const page = webPageOption(payload);
      if (page) options.push(page);
    }
    for (const plugin of getGlobal('LOCAL_PLUGINS').getLocalPlugins()) {
      for (const fe of plugin.features || []) {
        if (fe.platform?.length && !fe.platform.includes(process.platform)) continue;
        const cmds = fe.cmds || [];
        const featureMatch = text && matches(plugin.pluginName, fe.explain, ...cmds.filter((cmd) => typeof cmd === 'string'));
        // 在单个功能内合并同名入口，不同插件或功能的翻译入口分别保留。
        const labels = new Set<string>();
        for (const cmd of cmds) {
          const keyword = typeof cmd === 'string';
          if (keyword ? !!text : strict || !matchesTextCommand(cmd, payload)) continue;
          const label = commandLabel(cmd);
          if (labels.has(label)) continue;
          const hit = matchName(label, query);
          if (!hit && (keyword || (text && !featureMatch))) continue;
          // 搜索指令名时优先打开其关键词入口，避免把“翻译”本身作为待译原文。
          if (!text && !keyword && hit && cmds.includes(label)) continue;
          labels.add(label);
          options.push(pluginOption(plugin, fe, cmd, payload, hit));
        }
      }
    }
    if (text) return options.sort(compareSearchResults);
    // 应用仅参与普通检索，避免剪贴板的筛选词误启动应用。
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

  /** 先发布可立即打开的网页，完整搜索完成后再用同一输入的全部结果替换。 */
  const applySearch = (value: string, text: string, preview?: LauncherAction) => {
    if (currentPlugin.value.name || clipboardFile.value.length) return;
    optionsRef.value = preview ? [preview] : getOptionsFromSearchValue(value, false, text);
    resolvedQuery.value = value;
    resolvedText.value = text;
  };
  const search = debounce(applySearch, 100);
  watch(appList, () => {
    if (searchValue.value && !clipboardText.value) search(searchValue.value, '');
  });
  watch([searchValue, clipboardText, clipboardFile], ([value, text], [, previousText]) => {
    search.cancel();
    if (text !== previousText || !value) return applySearch(value, text);
    // 手输网址后可以立即回车，插件查询和应用匹配仍沿用防抖。
    const page = !text && !currentPlugin.value.name && webPageOption(value);
    if (page) applySearch(value, text, page);
    search(value, text);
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
