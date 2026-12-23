/**
 * @module 将剪贴板或系统传入的内容转换成启动器上下文，按内容类型提供本地操作和插件指令。
 */
import getCopyFiles from '@/common/utils/getCopyFiles';
import { clipboard, nativeImage, ipcRenderer } from 'electron';
import { getGlobal } from '@electron/remote';
import fs from 'fs';
import path from 'path';
import {
  commandLabel,
  isImageCommand,
  matchesFilesCommand,
} from '@/common/utils/pluginCommands';
import pluginClickEvent from './pluginClickEvent';
import { folderOption } from './goToFolder';
import localConfig from '../confOp';
import { ref, watch } from 'vue';

const normalizeFile = (file) => {
  if (typeof file?.path !== 'string') return null;
  if (typeof file.isFile === 'boolean' && typeof file.isDirectory === 'boolean')
    return file;
  try {
    const info = fs.statSync(file.path);
    return {
      path: file.path,
      name: path.basename(file.path) || file.path,
      isFile: info.isFile(),
      isDirectory: info.isDirectory(),
    };
  } catch {
    return null;
  }
};

export default ({ currentPlugin, searchValue, openPlugin, setOptionsRef }) => {
  const clipboardFile: any = ref([]);
  const clipboardText = ref('');
  let autoFillRevision = 0;
  watch([searchValue, currentPlugin], () => { autoFillRevision += 1; }, { flush: 'sync' });
  const setClipboardText = (text: string) => {
    autoFillRevision += 1;
    clipboardFile.value = [];
    clipboardText.value = text.trim() ? text : '';
  };
  const clearClipboard = () => {
    setClipboardText('');
    setOptionsRef([]);
  };

  const getPluginOptions = (files, image?: string) => {
    const options: Array<{
      name: string;
      value: string;
      icon: string;
      desc: string;
      type: string;
      click: () => void;
    }> = [];
    for (const plugin of getGlobal('LOCAL_PLUGINS').getLocalPlugins()) {
      for (const fe of plugin.features || []) {
        if (fe.platform?.length && !fe.platform.includes(process.platform)) continue;
        for (const cmd of fe.cmds || []) {
          const isImage = !!image && isImageCommand(cmd);
          if (!isImage && !matchesFilesCommand(cmd, files)) continue;
          const option = {
            name: commandLabel(cmd),
            value: 'plugin',
            icon: plugin.logo,
            desc: fe.explain,
            type: plugin.pluginType,
            click: () => {
              pluginClickEvent({
                plugin,
                fe,
                cmd,
                option,
                openPlugin,
                ext: {
                  code: fe.code,
                  type: cmd.type,
                  payload: isImage ? image : files,
                },
              });
              clearClipboard();
            },
          };
          options.push(option);
        }
      }
    }
    return options;
  };

  const showFiles = (files) => {
    const fileList = files.map(normalizeFile).filter(Boolean);
    if (fileList.length) {
      window.setSubInputValue({ value: '' });
      clipboardText.value = '';
      clipboardFile.value = fileList;
      const options: any[] = [
        {
          name: '复制路径',
          value: 'plugin',
          icon: require('../assets/link.png'),
          desc: '复制路径到剪切板',
          click: () => {
            clipboard.writeText(fileList.map((file) => file.path).join(','));
            ipcRenderer.send('msg-trigger', { type: 'hideMainWindow' });
          },
        },
      ];
      let image;
      if (fileList.length === 1) {
        const file = fileList[0];
        // 单个文件也提供前往所在目录的操作，多选时保留原有批量处理逻辑。
        if (file.isDirectory || file.isFile) options.push(folderOption(file.path));
        if (file.isFile && /\.(png|jpe?g|gif|webp|bmp|ico)$/i.test(file.path)) {
          const source = nativeImage.createFromPath(file.path);
          if (!source.isEmpty()) image = source.toDataURL();
        }
      }
      setOptionsRef([...options, ...getPluginOptions(fileList, image)]);
      return true;
    }
    return false;
  };

  const showImage = () => {
    const image = clipboard.readImage();
    if (image.isEmpty()) return false;
    const dataUrl = image.toDataURL();
    window.setSubInputValue({ value: '' });
    clipboardText.value = '';
    clipboardFile.value = [
      { isFile: true, isDirectory: false, path: null, dataUrl },
    ];
    setOptionsRef(getPluginOptions([], dataUrl));
    return true;
  };

  const searchFocus = async (files?, strict = true) => {
    const revision = ++autoFillRevision;
    if (currentPlugin.value.name) return;
    // Files explicitly supplied by the OS aren't taken from the clipboard.
    if (!strict) return showFiles(files || []);
    const isEmpty = () => !currentPlugin.value.name && !searchValue.value &&
      !clipboardText.value && !clipboardFile.value.length &&
      !document.querySelector<HTMLInputElement>('#search')?.value;
    if (!localConfig.getConfig()?.perf?.common?.autoPast || !isEmpty()) return;
    const recent = await ipcRenderer.invoke('launcher:clipboard-recent').catch(() => false);
    if (!recent || revision !== autoFillRevision || !isEmpty()) return;
    if (process.platform === 'darwin' && (clipboard.has('org.nspasteboard.ConcealedType') ||
      clipboard.has('org.nspasteboard.TransientType'))) return;
    if (showFiles(getCopyFiles() || []) || showImage()) return;
    const text = clipboard.readText();
    if (text.trim()) setClipboardText(text);
  };

  const readClipboardContent = (event: ClipboardEvent) => {
    autoFillRevision += 1;
    if (currentPlugin.value.name || event.defaultPrevented) return;
    const text = event.clipboardData?.getData('text/plain') || '';
    if (event.isTrusted && (showFiles(getCopyFiles() || []) || (!text.trim() && showImage()))) {
      event.preventDefault();
      return;
    }
    // Pasting into an existing search still behaves like editing an ordinary input.
    if (text.trim() && !(event.target as HTMLInputElement)?.value) {
      event.preventDefault();
      setClipboardText(text);
    }
  };

  return {
    searchFocus,
    clipboardFile,
    clipboardText,
    clearClipboard,
    setClipboardText,
    readClipboardContent,
  };
};
