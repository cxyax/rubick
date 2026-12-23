/**
 * @module 从 macOS 应用清单生成启动器的自动检索结果，手动添加的本地启动项由渲染进程管理。
 */
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import getMacApps from './get-mac-app';
import fs from 'fs';
import path from 'path';

import os from 'os';

// 独立缓存应用目录的图标，避免继续复用旧索引中同名辅助程序的图标。
const icondir = path.join(os.tmpdir(), 'ProcessIcon', 'Applications');

const exists = fs.existsSync(icondir);
if (!exists) {
  fs.mkdirSync(icondir, { recursive: true });
}

const isZhRegex = /[\u4e00-\u9fa5]/;

async function getAppIcon(appPath: string, nativeImage: any, name: string) {
  try {
    const iconpath = path.join(icondir, `${name}.png`);
    const iconnone = path.join(icondir, `${name}.none`);
    const exists = fs.existsSync(iconpath);
    const existsnone = fs.existsSync(iconnone);
    if (exists) return true;
    if (existsnone) return false;
    // const appName: string = appPath.split('/').pop() || '';
    // const extname: string = path.extname(appName);
    // const appSubStr: string = appName.split(extname)[0];
    // const path1 = path.join(appPath, `/Contents/Resources/App.icns`);
    // const path2 = path.join(appPath, `/Contents/Resources/AppIcon.icns`);
    // const path3 = path.join(appPath, `/Contents/Resources/${appSubStr}.icns`);
    // const path4 = path.join(
    //   appPath,
    //   `/Contents/Resources/${appSubStr.replace(' ', '')}.icns`
    // );
    // let iconPath: string = path1;
    // if (fs.existsSync(path1)) {
    //   iconPath = path1;
    // } else if (fs.existsSync(path2)) {
    //   iconPath = path2;
    // } else if (fs.existsSync(path3)) {
    //   iconPath = path3;
    // } else if (fs.existsSync(path4)) {
    //   iconPath = path4;
    // } else {
    //   // 性能最低的方式
    //   const resourceList = fs.readdirSync(
    //     path.join(appPath, `/Contents/Resources`)
    //   );
    //   const iconName = resourceList.filter(
    //     (file) => path.extname(file) === '.icns'
    //   )[0];
    //   if (!iconName) {
    //     fs.writeFileSync(iconnone, '');
    //     return false;
    //   }
    //   iconPath = path.join(appPath, `/Contents/Resources/${iconName}`);
    // }
    await getMacApps.app2png(appPath, iconpath);
    return true;
  } catch (e) {
    return false;
  }
}

/** 先筛选可独立启动的应用包，再提取图标和检索关键词。 */
export default async (nativeImage: any) => {
  let apps: any = await getMacApps.getApps();

  // 允许应用目录下的分类子目录，排除其他目录和宿主应用包内的辅助程序。
  const seen = new Set<string>();
  apps = apps.filter((app: any) => {
    if (typeof app?.path !== 'string') return false;
    const target = path.normalize(app.path);
    if (!target.startsWith('/Applications/') || !/\.app$/i.test(target) ||
        /\.app\//i.test(target) || seen.has(target)) return false;
    seen.add(target);
    return true;
  });
  for (const app of apps) {
    if (await getAppIcon(app.path, nativeImage, app._name)) {
      app.icon =
        'image://' +
        path.join(icondir, `${encodeURIComponent(app._name)}.png`);
    }
    // todo getApp size
  }
  // 图标提取失败时由启动器显示默认图标，仍保留可用的应用。
  apps = apps.map((app: any) => {
    const appName: any = app.path.split('/').pop();
    const extname = path.extname(appName);
    const appSubStr = appName.split(extname)[0];
    let fileOptions = {
      ...app,
      value: 'plugin',
      desc: app.path,
      pluginType: 'app',
      action: `open ${app.path.replace(/ /g, '\\ ') as string}`,
      keyWords: [appSubStr],
    };

    if (app._name && isZhRegex.test(app._name)) {
      // const [, pinyinArr] = translate(app._name);
      // const firstLatter = pinyinArr.map((py) => py[0]);
      // // 拼音
      // fileOptions.keyWords.push(pinyinArr.join(''));
      // // 缩写
      // fileOptions.keyWords.push(firstLatter.join(''));
      // 中文
      fileOptions.keyWords.push(app._name);
    }

    fileOptions = {
      ...fileOptions,
      name: app._name,
      names: JSON.parse(JSON.stringify(fileOptions.keyWords)),
    };
    return fileOptions;
  });

  return apps;
};
