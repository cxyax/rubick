import fs from 'fs';
import path from 'path';

/** Manifest paths are relative to the plugin, on every supported platform. */
export function resolvePluginResource(root: string, resource: unknown) {
  if (typeof resource !== 'string' || !resource || /[\0:]/.test(resource)) {
    throw new Error('插件资源路径无效');
  }
  const parts = resource.replace(/\\/g, '/').split('/');
  if (parts[0] === '' || parts.includes('..')) {
    throw new Error('插件资源路径无效');
  }
  return path.join(root, ...parts);
}

export function utoolsPluginFolders(baseDir: string, name: string) {
  if (!/^utools-[a-f0-9]{32}$/.test(name)) {
    throw new Error('导入插件标识无效');
  }
  return [
    path.join(baseDir, 'imported', name),
    path.join(baseDir, 'node_modules', name), // Imports made before the separate store.
  ];
}

export function getUtoolsArchiveFile(value: unknown) {
  return typeof value === 'string' && /^plugin-[a-f0-9]{16}\.asar$/.test(value)
    ? value
    : 'plugin.asar';
}

export function getUtoolsPluginFolder(baseDir: string, name: string) {
  const [folder, legacyFolder] = utoolsPluginFolders(baseDir, name);
  return fs.existsSync(folder) || !fs.existsSync(legacyFolder)
    ? folder
    : legacyFolder;
}
