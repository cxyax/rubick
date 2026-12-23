/**
 * @module 构建启动器的文件夹跳转结果并预览目标目录，实际打开操作交由主进程执行。
 */
import { ipcRenderer } from 'electron';
import { message } from 'ant-design-vue';
import { reactive } from 'vue';
import localConfig from '../confOp';
import { findTargetDirectory } from '@/common/utils/folderInput';
import { SearchRank } from '@/common/utils/launcherSearch';

export async function goToFolder(target = '') {
  try {
    const result = await ipcRenderer.invoke('launcher:go-to-folder', target);
    if (result) message.error(result);
  } catch (error) {
    message.error(error.message || String(error));
  }
}

/** 为输入或剪贴板路径生成跳转项，预览期间也可直接选择原始路径。 */
export function folderOption(target: string) {
  const english = localConfig.getConfig().perf.common.lang === 'en-US';
  const option = reactive({
    name: english ? 'Go to Folder' : '前往文件夹',
    value: 'plugin',
    icon: require('../assets/folder.png'),
    desc: target,
    rank: SearchRank.FolderPath,
    resultCategory: 'folder' as const,
    click: () => goToFolder(target),
  });
  // 异步更新当前结果的副标题，避免磁盘访问阻塞输入或覆盖后续搜索。
  void findTargetDirectory(target.trim()).then((folder) => {
    if (folder) option.desc = folder;
  });
  return option;
}
