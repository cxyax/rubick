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
