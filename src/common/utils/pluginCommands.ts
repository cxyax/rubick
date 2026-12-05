const anyRegExp = (pattern: unknown, value: string) => {
  if (typeof pattern !== 'string' || !pattern) return false;
  try {
    const literal = /^\/([\s\S]*)\/([a-z]*)$/.exec(pattern);
    return (
      literal ? new RegExp(literal[1], literal[2]) : new RegExp(pattern)
    ).test(value);
  } catch {
    return false; // A broken third-party pattern must not block other results.
  }
};

export const commandLabel = (cmd) =>
  typeof cmd === 'string' ? cmd : cmd?.label || '';

const withinLimits = (value: number, cmd) => {
  const min = cmd.minLength ?? cmd.minNum;
  const max = cmd.maxLength ?? cmd.maxNum;
  return (min == null || value >= min) && (max == null || value <= max);
};

export function matchesTextCommand(cmd, value: string) {
  if (!value.trim() || !cmd || !withinLimits(value.length, cmd)) return false;
  if (cmd.type === 'over')
    return !cmd.exclude || !anyRegExp(cmd.exclude, value);
  return cmd.type === 'regex' && anyRegExp(cmd.match, value);
}

export function matchesFilesCommand(cmd, files) {
  if (
    !cmd ||
    !files.length ||
    !['files', 'file'].includes(cmd.type) ||
    !withinLimits(files.length, cmd)
  )
    return false;
  return files.every((file) => {
    if (cmd.fileType === 'file' && !file.isFile) return false;
    if (['directory', 'folder'].includes(cmd.fileType) && !file.isDirectory)
      return false;
    const name = file.name || file.path;
    if (Array.isArray(cmd.extensions) && cmd.extensions.length) {
      const lower = name.toLowerCase();
      if (
        !cmd.extensions.some(
          (ext) =>
            typeof ext === 'string' &&
            lower.endsWith('.' + ext.toLowerCase().replace(/^\./, ''))
        )
      )
        return false;
    }
    return !cmd.match || anyRegExp(cmd.match, name);
  });
}

export const isImageCommand = (cmd) =>
  cmd?.type === 'img' || cmd?.type === 'image';
