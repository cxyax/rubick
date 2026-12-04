/**
 * 从本机 uTools 插件目录读取插件清单，并将插件副本交给 Rubick 管理。
 * 此模块不修改 uTools 的插件文件或用户数据。
 */
import { app } from 'electron';
import fs from 'fs-extra';
import originalFs from 'original-fs';
import path from 'path';
import { createHash } from 'crypto';
import { pathToFileURL } from 'url';
import { promisify } from 'util';
import { PLUGIN_INSTALL_DIR } from '@/common/constans/main';

/** 原样复制 ASAR 文件，避免 Electron 将包本身解析为虚拟目录。 */
const copyArchive = promisify(originalFs.copyFile);

/** 从 uTools 导入插件的逐项结果。 */
interface UtoolsImportResult {
  /** 成功导入的插件名称。 */
  imported: string[];
  /** 已安装或目标目录已占用的插件名称。 */
  skipped: string[];
  /** 无法导入的插件及原因。 */
  failed: { name: string; reason: string }[];
}

/** 限定插件清单中的资源路径位于插件包内。 */
function resolvePluginResource(value: string): string {
  if (typeof value !== 'string' || !value || path.isAbsolute(value) ||
      value.split(/[\\/]/).includes('..') || /^[a-zA-Z]:/.test(value)) {
    throw new Error('插件资源路径无效');
  }
  return value;
}

/** 扫描本机 uTools 插件包，逐个复制并登记可识别的插件。 */
export async function importFromUtools(registerPlugin): Promise<UtoolsImportResult> {
  const sourceDir = path.join(app.getPath('appData'), 'uTools', 'plugins');
  if (!fs.existsSync(sourceDir)) {
    throw new Error('未找到 uTools 插件目录，请确认已安装 uTools');
  }
  const result: UtoolsImportResult = { imported: [], skipped: [], failed: [] };
  const archives = (await fs.readdir(sourceDir)).filter((name) => name.endsWith('.asar'));
  const targetRoot = path.join(PLUGIN_INSTALL_DIR, 'node_modules');
  await fs.ensureDir(targetRoot);

  for (const archive of archives) {
    const source = path.join(sourceDir, archive);
    let displayName = archive;
    let createdDir = '';
    try {
      // Electron 的文件系统支持直接读取 asar 内的插件清单。
      const manifest = JSON.parse(await fs.readFile(path.join(source, 'plugin.json'), 'utf8'));
      displayName = manifest.pluginName || manifest.name || archive;
      if (!Array.isArray(manifest.features) ||
          manifest.features.some((feature) => !feature || !Array.isArray(feature.cmds))) {
        throw new Error('插件功能清单格式不受支持');
      }
      if (manifest.platform && (!Array.isArray(manifest.platform) || !manifest.platform.includes(process.platform))) {
        throw new Error('插件不支持当前操作系统');
      }
      const identity = String(manifest.name || path.basename(archive, '.asar'));
      const name = `utools-${createHash('md5').update(identity).digest('hex')}`;
      const targetDir = path.join(targetRoot, name);
      if (global.LOCAL_PLUGINS.getLocalPlugins().some((plugin) => plugin.name === name) || fs.existsSync(targetDir)) {
        result.skipped.push(displayName);
        continue;
      }
      const main = manifest.main ? resolvePluginResource(manifest.main) : '';
      const preload = manifest.preload ? resolvePluginResource(manifest.preload) : '';
      const logo = manifest.logo ? resolvePluginResource(manifest.logo) : '';
      // 独占创建目标目录，避免覆盖其他插件或本地文件。
      await fs.mkdir(targetDir);
      createdDir = targetDir;
      const targetArchive = path.join(targetDir, 'plugin.asar');
      // 清单仍通过 Electron 读取，插件包本体则使用原始文件系统复制。
      await copyArchive(source, targetArchive, originalFs.constants.COPYFILE_EXCL);
      if (await fs.pathExists(`${source}.unpacked`)) {
        await fs.copy(`${source}.unpacked`, `${targetArchive}.unpacked`, { overwrite: false, errorOnExist: true });
      }
      const plugin = {
        ...manifest,
        name,
        source: 'utools',
        sourcePluginName: identity,
        pluginType: 'ui',
        features: manifest.features.map((feature) => ({
          ...feature,
          explain: feature.explain || feature.description || '',
        })),
        main: main ? path.join('plugin.asar', main) : '',
        preload,
        logo: logo ? pathToFileURL(path.join(targetArchive, logo)).href : '',
        development: undefined,
      };
      // 复制完成后才写入 Rubick 的已安装列表。
      registerPlugin(plugin);
      createdDir = '';
      result.imported.push(displayName);
    } catch (error) {
      // 仅清理本次新建且尚未登记的目录。
      if (createdDir) await fs.remove(createdDir);
      result.failed.push({ name: displayName, reason: error.message || String(error) });
    }
  }
  return result;
}

/** 删除 Rubick 保存的 uTools 插件副本，不触碰原始插件目录。 */
export async function removeImportedUtoolsPlugin(name: string): Promise<void> {
  if (!/^utools-[a-f0-9]{32}$/.test(name)) {
    throw new Error('导入插件标识无效');
  }
  await fs.remove(path.join(PLUGIN_INSTALL_DIR, 'node_modules', name));
}
