/**
 * @module 解析启动器的本地路径，为结果预览和实际跳转提供一致的目录判断，不负责打开窗口。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

function unquote(input: string) {
  return input.trim().replace(/^("|')([\s\S]*)\1$/, '$2');
}

export function isFolderPath(input: string) {
  // Text suggestions require a literal slash; explicit folder actions use the resolver below.
  return input.startsWith('/');
}

export function resolveFolderInput(input: string, home: string) {
  const value = unquote(input);
  if (/^file:\/\//i.test(value)) return fileURLToPath(value);
  if (value === '~') return home;
  if (/^~[\\/]/.test(value)) return path.join(home, value.slice(2));
  if (path.isAbsolute(value)) return path.normalize(value);
  throw new Error('请输入文件夹的完整路径');
}

/** 目录定位到自身，普通文件定位到所在目录，无效或不可访问的路径不提供跳转目标。 */
export async function findTargetDirectory(target: string): Promise<string | undefined> {
  // 根据实际文件类型判断，兼容无扩展名文件和名称带点的目录。
  const info = await fs.promises.stat(target).catch(() => undefined);
  if (info?.isDirectory()) return target;
  if (info?.isFile()) return path.dirname(target);
}
