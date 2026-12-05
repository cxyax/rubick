/** Scan and copy installed uTools packages without running them or editing the source. */
import { app } from 'electron';
import fs from 'fs-extra';
import originalFs from 'original-fs';
import path from 'path';
import { createHash, randomBytes } from 'crypto';
import { extractFile, statFile, uncache } from '@electron/asar';
import { pathToFileURL } from 'url';
import { promisify } from 'util';
import { PLUGIN_INSTALL_DIR } from '@/common/constans/main';
import {
  getUtoolsPluginFolder,
  resolvePluginResource,
  utoolsPluginFolders,
} from './pluginResources';

const copyArchive = promisify(originalFs.copyFile);
const commandTypes = new Set([
  'regex',
  'over',
  'img',
  'image',
  'file',
  'files',
]);

type ImportCandidate = {
  id: string;
  name: string;
  description?: string;
  version?: string;
  status: 'available' | 'reimport' | 'blocked';
  reason?: string;
  warnings?: string[];
};

type ImportResult = {
  imported: string[];
  reimported: string[];
  skipped: string[];
  failed: { name: string; reason: string }[];
};

type InstalledPlugin = { name: string; source?: string; sourcePluginName?: string };
let importing = false;
const changingPlugins = new Set<string>();

const pathPresent = (folder: string): boolean => {
  try {
    fs.lstatSync(folder);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
};

const text = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

function isUtoolsDeveloperTool(manifest) {
  const name = text(manifest.name).toLowerCase();
  const title = text(manifest.pluginName).toLowerCase().replace(/\s/g, '');
  return (
    ['developer', 'utools-developer', 'utools-devtools'].includes(name) ||
    [
      'utools开发者工具',
      'utools开发者工具插件',
      'utoolsdevelopertools',
    ].includes(title)
  );
}

async function getSourceArchives() {
  const dir = path.join(app.getPath('appData'), 'uTools', 'plugins');
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    return new Map<string, string>(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.asar'))
        .map(({ name }) => [name, path.join(dir, name)])
    );
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(
        '未找到 uTools 插件目录，请确认本机已安装 uTools 和插件。'
      );
    }
    throw error;
  }
}

async function inspectArchive(
  id: string,
  source: string,
  installed: Map<string, InstalledPlugin>,
  archiveFile = 'plugin.asar'
) {
  const candidate: ImportCandidate = { id, name: id, status: 'blocked' };
  try {
    let manifest;
    try {
      // Electron caches ASAR contents by path. uTools can update a package in place.
      uncache(source);
      const info = statFile(source, 'plugin.json', false);
      if (!('size' in info) || !info.size || info.size > 2 * 1024 * 1024)
        throw new Error('Invalid manifest size');
      manifest = JSON.parse(extractFile(source, 'plugin.json').toString('utf8').replace(/^\uFEFF/, ''));
    } catch {
      throw new Error('无法读取插件清单 plugin.json');
    }
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      throw new Error('插件清单格式无效');
    }
    if (isUtoolsDeveloperTool(manifest)) return null;

    const identity = text(manifest.name) || path.basename(id, '.asar');
    const name = 'utools-' + createHash('md5').update(identity).digest('hex');
    candidate.name = text(manifest.pluginName) || identity;
    candidate.description = text(manifest.description);
    candidate.version = text(manifest.version);

    const folders = utoolsPluginFolders(PLUGIN_INSTALL_DIR, name);
    const [targetDir] = folders;
    const previous = installed.get(name);
    const replacing = previous?.source === 'utools' && previous.sourcePluginName === identity;
    if (previous && !replacing) throw new Error('Rubick 已安装同名插件，不能覆盖');
    if (!replacing && folders.some(pathPresent)) {
      throw new Error('Rubick 中已有未登记的同名插件文件，请先清理原副本');
    }
    if (
      manifest.platform?.length &&
      (!Array.isArray(manifest.platform) ||
        !manifest.platform.includes(process.platform))
    ) {
      throw new Error('插件不支持当前操作系统');
    }
    if (!Array.isArray(manifest.features)) {
      throw new Error('插件功能清单格式不受支持');
    }
    const warnings = new Set<string>();
    const features = manifest.features.flatMap((feature) => {
      if (!text(feature?.code) || !Array.isArray(feature.cmds)) {
        warnings.add('部分功能的清单格式不受支持');
        return [];
      }
      const cmds = feature.cmds.filter((cmd) => {
        if (typeof cmd === 'string') return !!text(cmd);
        if (!cmd || !text(cmd.label) || !commandTypes.has(cmd.type)) {
          warnings.add(
            cmd?.type === 'window'
              ? '不支持由前台窗口触发的功能'
              : '有功能的触发方式不受支持'
          );
          return false;
        }
        return true;
      });
      return cmds.length
        ? [
            {
              ...feature,
              cmds,
              explain: text(feature.explain) || text(feature.description),
              dynamic: undefined,
            },
          ]
        : [];
    });
    if (!features.length) throw new Error('没有 Rubick 可以识别的插件功能');

    const resource = async (key: string) => {
      const value = manifest[key];
      if (value == null || value === '') return '';
      const relative = path.relative(source, resolvePluginResource(source, value));
      try {
        const info = statFile(source, relative);
        if ('size' in info && (!info.unpacked || (await fs.stat(path.join(source + '.unpacked', relative))).isFile()))
          return relative;
      } catch {
        // Reject manifest references to files that are absent from the package.
      }
      if (key === 'logo') return '';
      throw new Error(key === 'main' ? '缺少插件入口文件' : '缺少插件预加载脚本');
    };
    const [main, preload, logo] = await Promise.all(
      ['main', 'preload', 'logo'].map(resource)
    );
    if (!main && !preload) throw new Error('没有插件入口或预加载脚本');
    const unpacked = await fs.pathExists(source + '.unpacked');
    if (unpacked)
      warnings.add('包含独立文件，原生模块可能与当前系统或运行时不兼容');
    if (manifest.ai || manifest.tools)
      warnings.add('插件声明了当前不支持的 AI 或工具集成');
    if (features.some((feature) => feature.mainPush))
      warnings.add('搜索框不会自动获取插件的实时预览，可直接运行对应功能');
    const archive = path.join(targetDir, archiveFile);
    const height = manifest.pluginSetting?.height;
    const plugin = {
      name,
      pluginName: candidate.name,
      description: candidate.description,
      author: text(manifest.author),
      version: candidate.version,
      source: 'utools',
      sourcePluginName: identity,
      archiveFile,
      pluginType: 'ui',
      features,
      platform:
        Array.isArray(manifest.platform) && manifest.platform.length
          ? manifest.platform
          : undefined,
      pluginSetting:
        Number.isFinite(height) && height >= 0 ? { height } : undefined,
      main: main
        ? path.posix.join(archiveFile, main.split(path.sep).join('/'))
        : '',
      preload,
      logo: logo ? pathToFileURL(path.join(archive, logo)).href : '',
      compatibilityWarnings: [...warnings],
    };
    return {
      candidate: {
        ...candidate,
        status: replacing ? 'reimport' as const : 'available' as const,
        warnings: [...warnings],
      },
      plugin,
      folders,
      unpacked,
    };
  } catch (error) {
    return {
      candidate: { ...candidate, reason: error.message || String(error) },
    };
  } finally {
    uncache(source);
  }
}

const installedPlugins = () =>
  new Map<string, InstalledPlugin>(
    global.LOCAL_PLUGINS.getLocalPlugins().map((plugin) => [plugin.name, plugin])
  );

export async function scanUtoolsPlugins(): Promise<ImportCandidate[]> {
  const installed = installedPlugins();
  const candidates: ImportCandidate[] = [];
  for (const [id, source] of await getSourceArchives()) {
    const entry = await inspectArchive(id, source, installed);
    if (entry) candidates.push(entry.candidate);
  }
  return candidates.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

export async function importFromUtools(
  ids: string[],
  registerPlugin: (plugin, replacing: boolean) => void,
  reimportIds: string[] = [],
  isRunning: (name: string) => boolean = () => false
): Promise<ImportResult> {
  const result: ImportResult = { imported: [], reimported: [], skipped: [], failed: [] };
  if (!Array.isArray(ids) || !ids.length) return result;
  if (importing) throw new Error('已有导入任务正在进行，请稍后再试');
  importing = true;
  try {
    const sources = await getSourceArchives();
    const replacements = new Set(Array.isArray(reimportIds) ? reimportIds : []);
    const completed = new Set<string>();
    for (const id of new Set(ids)) {
      if (typeof id !== 'string') continue;
      const source = sources.get(id);
      if (!source) {
        result.failed.push({ name: id, reason: '未找到此插件包，请重新扫描' });
        continue;
      }
      const entry = await inspectArchive(id, source, installedPlugins());
      if (!entry) continue; // The official developer tool is never imported, even via IPC.
      const { candidate, plugin, folders, unpacked } = entry;
      if (!plugin || !folders) {
        result.failed.push({ name: candidate.name, reason: candidate.reason });
        continue;
      }
      const replacing = candidate.status === 'reimport';
      if (completed.has(plugin.name) || (replacing && !replacements.has(id))) {
        result.skipped.push(candidate.name);
        continue;
      }

      if (changingPlugins.has(plugin.name)) {
        result.failed.push({ name: candidate.name, reason: '此插件正在卸载，请稍后再导入' });
        continue;
      }
      const [targetDir] = folders;
      let staging = '';
      let previousDir: string | undefined;
      let published = false;
      let keepBackup = false;
      changingPlugins.add(plugin.name);
      try {
        const parent = path.dirname(targetDir);
        await fs.ensureDir(parent);
        staging = await fs.mkdtemp(path.join(parent, '.rubick-import-'));
        const nextDir = path.join(staging, 'next');
        await fs.mkdir(nextDir);
        // A new path is required even after uninstall, since old ASAR handles can survive.
        const archiveFile = 'plugin-' + randomBytes(8).toString('hex') + '.asar';
        const stagedArchive = path.join(nextDir, archiveFile);
        await copyArchive(source, stagedArchive, originalFs.constants.COPYFILE_EXCL);
        if (unpacked) {
          await fs.copy(source + '.unpacked', stagedArchive + '.unpacked', {
            overwrite: false,
            errorOnExist: true,
          });
        }
        const staged = await inspectArchive(id, stagedArchive, installedPlugins(), archiveFile);
        if (!staged?.plugin || staged.plugin.name !== plugin.name || staged.candidate.status !== candidate.status) {
          throw new Error(staged?.candidate.reason || '插件包或安装状态已变化，请重新扫描');
        }
        if (replacing && isRunning(plugin.name)) {
          throw new Error('请先关闭此插件及其独立窗口，再重新导入');
        }
        // Commit in one turn so the launcher cannot open the old copy during the swap.
        const existingDir = folders.find(pathPresent);
        if (existingDir) {
          if (!replacing) throw new Error('Rubick 中已有同名插件文件，请重新扫描');
          fs.renameSync(existingDir, path.join(staging, 'previous'));
          previousDir = existingDir;
        }
        fs.renameSync(nextDir, targetDir);
        published = true;
        registerPlugin(staged.plugin, replacing);
        completed.add(plugin.name);
        (replacing ? result.reimported : result.imported).push(staged.candidate.name);
      } catch (error) {
        let reason = error.message || String(error);
        try {
          if (published) fs.renameSync(targetDir, path.join(staging, 'next'));
          if (previousDir) fs.renameSync(path.join(staging, 'previous'), previousDir);
        } catch (rollbackError) {
          keepBackup = true;
          reason += `；未能恢复原副本，文件保留在 ${staging}：${rollbackError.message}`;
        }
        result.failed.push({ name: candidate.name, reason });
      } finally {
        if (staging && !keepBackup) await fs.remove(staging).catch(() => undefined);
        changingPlugins.delete(plugin.name);
      }
    }
    return result;
  } finally {
    importing = false;
  }
}

export async function removeImportedUtoolsPlugin(name: string): Promise<void> {
  if (changingPlugins.has(name)) throw new Error('此插件正在导入或卸载，请稍后再试');
  changingPlugins.add(name);
  try {
    await fs.remove(getUtoolsPluginFolder(PLUGIN_INSTALL_DIR, name));
  } finally {
    changingPlugins.delete(name);
  }
}
