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

/** 目录定位到自身，文件定位到所在目录，带扩展名的文件已移走时仍可前往原目录。 */
export async function findTargetDirectory(target: string): Promise<string | undefined> {
  try {
    // 优先使用实际类型，兼容无扩展名文件和名称带点的目录。
    const info = await fs.promises.stat(target);
    if (info.isDirectory()) return target;
    if (info.isFile()) return path.dirname(target);
  } catch (error) {
    // 仅在文件缺失时尝试上级目录，保留无权限或明确输入目录时的错误提示。
    if (error.code !== 'ENOENT' || target.endsWith(path.sep) || path.extname(target).length < 2) return;
    const parent = path.dirname(target);
    const info = await fs.promises.stat(parent).catch(() => undefined);
    if (info?.isDirectory()) return parent;
  }
}
