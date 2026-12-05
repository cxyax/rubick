import { ipcRenderer } from 'electron';
import { message } from 'ant-design-vue';
import localConfig from '../confOp';
import { SearchRank } from '@/common/utils/launcherSearch';

export async function goToFolder(target = '') {
  try {
    const result = await ipcRenderer.invoke('launcher:go-to-folder', target);
    if (result) message.error(result);
  } catch (error) {
    message.error(error.message || String(error));
  }
}

export function folderOption(target: string) {
  const english = localConfig.getConfig().perf.common.lang === 'en-US';
  return {
    name: english ? 'Go to Folder' : '前往文件夹',
    value: 'plugin',
    icon: require('../assets/folder.png'),
    desc: target,
    rank: SearchRank.FolderPath,
    resultCategory: 'folder' as const,
    click: () => goToFolder(target),
  };
}
