import fs from 'fs';
import path from 'path';
import os from 'os';
import { shell } from 'electron';

const filePath = path.resolve(
  'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs'
);

const startMenu = path.join(
  os.homedir(),
  'AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs'
);

const isZhRegex = /[\u4e00-\u9fa5]/;
const icondir = path.join(os.tmpdir(), 'ProcessIcon');
if (!fs.existsSync(icondir)) {
  fs.mkdirSync(icondir);
}

const getico = async (app) => {
  const iconpath = path.join(icondir, `${app.name}.png`);
  if (fs.existsSync(iconpath)) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fileIcon = require('extract-file-icon');
    const buffer = fileIcon(app.desc, 32);
    await fs.promises.writeFile(iconpath, buffer, 'base64');
  } catch (e) {
    console.log(e, app.desc);
  }
};

function readApp(filedir: string, filename: string) {
  let target: string;
  try {
    target = shell.readShortcutLink(filedir).target;
  } catch {
    return;
  }
  if (!target || target.toLowerCase().includes('unin')) return;

  const appName = filename.split('.')[0];
  const keyWords = [appName, path.basename(target, '.exe')];
  if (!isZhRegex.test(appName)) {
    keyWords.push(
      appName
        .split(' ')
        .map((word) => word[0])
        .join('')
    );
  }

  const appInfo = {
    value: 'plugin',
    desc: target,
    type: 'app',
    icon: path.join(icondir, `${encodeURIComponent(appName)}.png`),
    pluginType: 'app',
    action: `start "dummyclient" "${target}"`,
    keyWords,
    name: appName,
    names: [...keyWords],
  };
  void getico(appInfo);
  return appInfo;
}

type AppEntry = NonNullable<ReturnType<typeof readApp>>;

async function fileDisplay(dir: string, apps: AppEntry[]) {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(dir, { withFileTypes: true });
  } catch (error) {
    // A Start menu folder may be missing or removed during the scan.
    if (error.code === 'ENOENT') return;
    throw error;
  }
  for (const entry of entries) {
    const filedir = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await fileDisplay(filedir, apps);
    } else if (entry.isFile()) {
      const app = readApp(filedir, entry.name);
      if (app) apps.push(app);
    }
  }
}

export default async (): Promise<AppEntry[]> => {
  const apps: AppEntry[] = [];
  await fileDisplay(filePath, apps);
  await fileDisplay(startMenu, apps);
  return apps;
};
