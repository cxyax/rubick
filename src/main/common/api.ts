/**
 * @module 在主进程分发启动器与插件的系统操作，校验调用来源并协调原生窗口、文件和数据访问。
 */
import {
  BrowserWindow,
  WebContents,
  webContents,
  ipcMain,
  dialog,
  app,
  Notification,
  nativeImage,
  clipboard,
  screen,
  shell,
} from 'electron';
import fs from 'fs';
import { screenCapture } from '@/core';
import plist from 'plist';
import ks from 'node-key-sender';

import {
  DECODE_KEY,
  PLUGIN_INSTALL_DIR as baseDir,
} from '@/common/constans/main';
import getCopyFiles from '@/common/utils/getCopyFiles';
import common from '@/common/utils/commonConst';

import { runner, detach } from '../browsers';
import DBInstance from './db';
import path from 'path';
import { pathToFileURL } from 'url';
import { WINDOW_HEIGHT } from '@/common/constans/common';
import { findTargetDirectory, resolveFolderInput } from '@/common/utils/folderInput';
import { DEFAULT_DETACH_SHORTCUT, getDetachShortcut, matchesDetachShortcut } from '@/common/utils/launcherShortcuts';
import localConfig from './initLocalConfig';
import commonConst from '@/common/utils/commonConst';
import { copyFilesToWindowsClipboard } from './windowsClipboard';
import { isRandomDataPlugin, isVariableNamingPlugin, utoolsDbKey, utoolsProfile } from '@/common/utils/utoolsCompatibility';
import { restoreRandomDataFeatures } from '@/common/utils/quickLaunch';
import { commandLabel } from '@/common/utils/pluginCommands';
import { pasteFromLauncher } from './caretPaste';
import { setupClipboardFreshness } from './clipboardFreshness';
import { hideLauncher, showLauncher } from './launcherMotion';
import { setupLauncherDrag } from './launcherDrag';

/**
 *  sanitize input files 剪贴板文件合法性校验
 * @param input
 * @returns
 */
const sanitizeInputFiles = (input: unknown): string[] => {
  const candidates = Array.isArray(input)
    ? input
    : typeof input === 'string'
    ? [input]
    : [];
  return candidates
    .map((filePath) => (typeof filePath === 'string' ? filePath.trim() : ''))
    .filter((filePath) => {
      if (!filePath) return false;
      try {
        return fs.existsSync(filePath);
      } catch {
        return false;
      }
    });
};

const runnerInstance = runner();
const detachInstance = detach();
const asyncDbMethods = new Set([
  'dbGet', 'dbPut', 'dbRemove', 'dbBulkDocs', 'dbAllDocs',
  'dbPostAttachment', 'dbGetAttachment', 'dbGetAttachmentType',
]);

class API extends DBInstance {
  private detachShortcut = DEFAULT_DETACH_SHORTCUT;
  private shortcutRecorderId?: number;
  private clipboardEditorOpen = false;

  protected dbKey(event?) {
    return utoolsDbKey(event && runnerInstance.getPlugin(event.sender)) || super.dbKey();
  }

  init(mainWindow: BrowserWindow) {
    setupClipboardFreshness(mainWindow);
    setupLauncherDrag(mainWindow);
    // 响应 preload.js 事件
    ipcMain.on('msg-trigger', async (event, arg) => {
      try {
        const window = arg.winId ? BrowserWindow.fromId(arg.winId) : mainWindow;
        event.returnValue = await this[arg.type](arg, window, event);
      } catch (error) {
        event.returnValue = error;
      }
    });
    ipcMain.handle('utools:db', (event, { method, data } = {}) => {
      if (runnerInstance.getPlugin(event.sender)?.source !== 'utools' || !asyncDbMethods.has(method)) return;
      return this[method]({ data }, undefined, event);
    });
    ipcMain.on('launcher:clipboard-editing', (event, open) => {
      if (event.sender === mainWindow.webContents) this.clipboardEditorOpen = open === true;
    });
    this.restoreQuickLaunch(mainWindow).catch((error) => console.warn('Quick launch:', error.message));
    ipcMain.handle('launcher:go-to-folder', async (event, input) => {
      if (event.sender !== mainWindow.webContents || typeof input !== 'string') return;
      try {
        let target: string;
        if (input) {
          target = resolveFolderInput(input, app.getPath('home'));
        } else {
          const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
            title: '前往文件夹',
            properties: ['openDirectory'],
          });
          if (canceled) return;
          [target] = filePaths;
        }
        // 执行时重新确认目标类型，文件路径只打开所在目录，避免启动关联应用。
        const folder = await findTargetDirectory(target);
        if (!folder) return '未找到该文件或文件夹，请检查路径';
        const error = await shell.openPath(folder);
        if (!error) hideLauncher(mainWindow);
        return error;
      } catch (error) {
        return error.message;
      }
    });
    const refreshDetachShortcut = async () => {
      const config = await localConfig.getConfig();
      this.detachShortcut = getDetachShortcut(config?.perf?.shortCut?.separate);
    };
    refreshDetachShortcut();
    ipcMain.on('re-register', refreshDetachShortcut);
    ipcMain.on('launcher:record-detach-shortcut', (event, active) => {
      if (this.currentPlugin?.name !== 'rubick-system-feature' ||
          event.sender !== runnerInstance.getView()?.webContents) return;
      this.shortcutRecorderId = active === true ? event.sender.id : undefined;
    });
    mainWindow.webContents.on('before-input-event', (event, input) =>
      this.handleLauncherKeyDown(event, input, mainWindow, mainWindow.webContents)
    );
    // 设置主窗口的 show/hide 事件监听
    this.setupMainWindowHooks(mainWindow);
  }

  private setupMainWindowHooks(mainWindow: BrowserWindow) {
    mainWindow.on('show', () => {
      // 触发插件的 onShow hook
      runnerInstance.executeHooks('Show', null);
    });

    mainWindow.on('hide', () => {
      this.clipboardEditorOpen = false;
      // 触发插件的 onHide hook
      runnerInstance.executeHooks('Hide', null);
    });
  }

  public getCurrentWindow = (window, e) => {
    return BrowserWindow.fromWebContents(e.sender) || BrowserWindow.getAllWindows().find(
      (candidate) => candidate.getBrowserViews().some((view) => view.webContents === e.sender)
    );
  };

  private handleLauncherKeyDown(event, input, window: BrowserWindow, contents: WebContents) {
    if (input.type !== 'keyDown' || input.isAutoRepeat || input.isComposing) return;
    if (this.currentPlugin && this.shortcutRecorderId !== contents.id &&
        matchesDetachShortcut(this.detachShortcut, input, process.platform === 'darwin')) {
      event.preventDefault();
      this.detachPlugin(null, window);
      return;
    }
    if (input.key === 'Escape' && !(input.meta || input.control || input.shift || input.alt)) {
      if (this.currentPlugin) this.removePlugin(null, window);
      else if (!this.clipboardEditorOpen) hideLauncher(window);
    }
  }

  public loadPlugin({ data: plugin }, window) {
    this.openPlugin({ data: plugin }, window);
  }

  public openPlugin({ data: plugin }, window) {
    if (plugin.platform && !plugin.platform.includes(process.platform)) {
      return new Notification({
        title: `插件不支持当前 ${process.platform} 系统`,
        body: `插件仅支持 ${plugin.platform.join(',')}`,
        icon: plugin.logo,
      }).show();
    }
    runnerInstance.removeView(window);
    window.setContentSize(window.getContentSize()[0], WINDOW_HEIGHT);
    // 模板文件
    if (!plugin.main) {
      plugin.tplPath = common.dev()
        ? 'http://localhost:8083/#/'
        : pathToFileURL(path.join(__static, 'tpl/index.html')).href;
    }
    if (plugin.name === 'rubick-system-feature') {
      plugin.logo = plugin.logo || pathToFileURL(path.join(__static, 'logo.png')).href;
      plugin.indexPath = commonConst.dev()
        ? 'http://localhost:8081/#/'
        : pathToFileURL(path.join(__static, 'feature/index.html')).href;
    } else if (!plugin.indexPath && plugin.source !== 'utools') {
      plugin.indexPath = pathToFileURL(path.resolve(baseDir, 'node_modules', plugin.name, plugin.main || 'index.html')).href;
    }
    runnerInstance.init(plugin, window);
    this.currentPlugin = plugin;
    window.webContents.executeJavaScript(
      `window.setCurrentPlugin(${JSON.stringify({
        currentPlugin: this.currentPlugin,
      })})`
    );
    showLauncher(window);
    const view = runnerInstance.getView();
    view?.webContents.on('before-input-event', (event, input) => {
      if (runnerInstance.getView() === view)
        this.handleLauncherKeyDown(event, input, window, view.webContents);
    });
  }

  public removePlugin(_arg, window) {
    runnerInstance.removeView(window);
    this.resetLauncher(window);
  }

  private resetLauncher(window) {
    this.currentPlugin = null;
    window.webContents.executeJavaScript('window.initRubick()').catch(() => undefined);
  }

  public isPluginRunning(name: string) {
    return webContents.getAllWebContents().some((contents) =>
      runnerInstance.getPlugin(contents)?.name === name
    );
  }

  public openPluginDevTools(_arg, window, event) {
    const view = this.getCurrentWindow(window, event)?.getBrowserView();
    view?.webContents.openDevTools({ mode: 'detach' });
  }

  public hideMainWindow(arg, window) {
    hideLauncher(window);
  }

  public showMainWindow(arg, window) {
    showLauncher(window);
  }

  public showOpenDialog({ data }, window) {
    return dialog.showOpenDialogSync(window, data);
  }

  public showSaveDialog({ data }, window) {
    return dialog.showSaveDialogSync(window, data);
  }

  public setExpendHeight({ data: height }, window: BrowserWindow, e) {
    const originWindow = this.getCurrentWindow(window, e);
    if (!originWindow) return;
    const targetHeight = Math.max(WINDOW_HEIGHT, Math.round(height));
    if (!Number.isFinite(targetHeight)) return;
    originWindow.setContentSize(originWindow.getContentSize()[0], targetHeight);
    const screenPoint = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(screenPoint);
    const position =
      originWindow.getPosition()[1] + targetHeight > display.bounds.height
        ? height - 60
        : 0;
    originWindow.webContents.executeJavaScript(
      `window.setPosition && typeof window.setPosition === "function" && window.setPosition(${position})`
    );
  }

  public setSubInput({ data }, window, e) {
    const originWindow = this.getCurrentWindow(window, e);
    if (!originWindow) return;
    originWindow.webContents.executeJavaScript(
      `window.setSubInput(${JSON.stringify({
        placeholder: data.placeholder,
      })})`
    );
  }

  public subInputBlur(_arg, _window, event) {
    event.sender.focus();
  }

  public subInputFocus(_arg, window, event) {
    const owner = this.getCurrentWindow(window, event);
    owner?.webContents.focus();
    owner?.webContents.executeJavaScript('document.querySelector("#search, .detach input")?.focus()').catch(() => undefined);
  }

  public utoolsWindowType(_arg, window, event) {
    const owner = this.getCurrentWindow(window, event);
    if (owner === window) return 'main';
    return owner?.webContents === event.sender ? 'browser' : 'detach';
  }

  public setUtoolsExpandHeight({ data }, window, event) {
    const plugin = runnerInstance.getPlugin(event.sender);
    return this.setExpendHeight({ data: (plugin?.source === 'utools' ? WINDOW_HEIGHT : 0) + Number(data) }, window, event);
  }

  public utoolsOutPlugin({ data }, window, event) {
    const owner = this.getCurrentWindow(window, event);
    if (owner === window && event.sender === runnerInstance.getView()?.webContents) {
      runnerInstance.removeView(window, data?.kill !== true);
      this.resetLauncher(window);
    } else if (owner !== window) owner?.close();
  }

  public createUtoolsBrowserWindow({ data }, _window, event) {
    return runnerInstance.createUtoolsChild(event.sender, data.url, data.options);
  }

  public utoolsApiVersion(_arg, _window, event) {
    return utoolsProfile(runnerInstance.getPlugin(event.sender))?.apiVersion;
  }

  public utoolsSendToParent({ data }, _window, event) {
    return runnerInstance.sendToUtoolsParent(event.sender, data?.channel, data?.args);
  }

  public async utoolsOpenWebPage({ data }, _window, event) {
    if (runnerInstance.getPlugin(event.sender)?.source !== 'utools' ||
        typeof data?.url !== 'string' || !/^https?:\/\//i.test(data.url)) return false;
    await shell.openExternal(new URL(data.url).href);
    return true;
  }

  public utoolsRedirect({ data }, window, event) {
    if (!runnerInstance.getPlugin(event.sender)) return false;
    const [target, command] = Array.isArray(data?.label) ? data.label : [null, data?.label];
    if (typeof command !== 'string' || !command) return false;
    for (const plugin of global.LOCAL_PLUGINS.getLocalPlugins()) {
      if (target && plugin.name !== target && plugin.pluginName !== target) continue;
      for (const feature of plugin.features || []) {
        if (feature.platform?.length && !feature.platform.includes(process.platform)) continue;
        const cmd = feature.cmds?.find((item) => commandLabel(item) === command);
        if (!cmd || (typeof cmd !== 'string' && data.payload == null)) continue;
        this.openPlugin({ data: {
          ...plugin,
          feature,
          cmd: command,
          ext: { code: feature.code, type: cmd.type || 'text', payload: data.payload ?? null },
        } }, window);
        return true;
      }
    }
    return false;
  }

  public sendSubInputChangeEvent({ data }) {
    runnerInstance.executeHooks('SubInputChange', data);
  }

  public removeSubInput(data, window, e) {
    const originWindow = this.getCurrentWindow(window, e);
    if (!originWindow) return;
    originWindow.webContents.executeJavaScript(`window.removeSubInput()`);
  }

  public setSubInputValue({ data }, window, e) {
    const originWindow = this.getCurrentWindow(window, e);
    if (!originWindow) return;
    originWindow.webContents.executeJavaScript(
      `window.setSubInputValue(${JSON.stringify({
        value: data.text,
      })})`
    );
    runnerInstance.executeIn(e.sender, 'SubInputChange', data);
  }

  public getPath({ data }) {
    return app.getPath(data.name);
  }

  public utoolsGetPath({ data }, _window, event) {
    const plugin = runnerInstance.getPlugin(event.sender);
    if (data.name !== 'temp' || !utoolsDbKey(plugin)) return this.getPath({ data });
    const folder = path.join(app.getPath('userData'), 'utools-cache', plugin.name);
    fs.mkdirSync(folder, { recursive: true });
    return folder;
  }

  public utoolsHideMainWindowPasteText({ data }, window, event) {
    const plugin = runnerInstance.getPlugin(event.sender);
    if (!plugin || typeof data?.text !== 'string') return false;
    const text = data.text;
    clipboard.writeText(text);
    if (window.isVisible() && runnerInstance.getView()?.webContents === event.sender &&
        this.getCurrentWindow(window, event) === window) {
      // Variable naming opts out of unverified Ctrl+V on non-macOS platforms.
      const legacyPaste = isVariableNamingPlugin(plugin) ? undefined : () =>
        this.simulateKeyboardTap({ data: { key: 'v', modifier: ['ctrl'] } });
      pasteFromLauncher(window, text, legacyPaste);
    }
    return true;
  }

  public showNotification({ data: { body } }) {
    if (!Notification.isSupported()) return;
    'string' != typeof body && (body = String(body));
    const plugin = this.currentPlugin;
    const notify = new Notification({
      title: plugin ? plugin.pluginName : null,
      body,
      icon: plugin ? plugin.logo : null,
    });
    notify.show();
  }

  public copyImage = ({ data }) => {
    if (typeof data.img !== 'string') return false;
    const image = data.img.startsWith('data:')
      ? nativeImage.createFromDataURL(data.img)
      : nativeImage.createFromPath(data.img);
    if (image.isEmpty()) return false;
    clipboard.writeImage(image);
    return true;
  };

  public copyText({ data }) {
    clipboard.writeText(String(data.text));
    return true;
  }

  public copyFile({ data }) {
    const targetFiles = sanitizeInputFiles(data?.file);

    if (!targetFiles.length) {
      return false;
    }

    if (process.platform === 'darwin') {
      try {
        clipboard.writeBuffer(
          'NSFilenamesPboardType',
          Buffer.from(plist.build(targetFiles))
        );
        return true;
      } catch {
        return false;
      }
    }

    if (process.platform === 'win32') {
      return copyFilesToWindowsClipboard(targetFiles);
    }

    return false;
  }

  private async restoreQuickLaunch(window: BrowserWindow) {
    const registry = global.LOCAL_PLUGINS;
    const plugin = registry.getLocalPlugins().find(isRandomDataPlugin);
    if (!plugin) return;
    const order: any = await this.dbGet({ data: { id: 'commands-order-storage' } });
    if (!Array.isArray(order?.value)) return;
    const ids = order.value.filter((id) => typeof id === 'string' && id.startsWith('cmd-'));
    const docs = await this.dbAllDocs({ data: { key: ids } });
    if (!Array.isArray(docs) || registry.getLocalPlugins().find(isRandomDataPlugin) !== plugin) return;
    const features = restoreRandomDataFeatures(plugin.features || [], ids, docs);
    if (JSON.stringify(plugin.features) !== JSON.stringify(features)) {
      registry.updatePlugin({ ...plugin, features });
      if (!window.isDestroyed()) window.webContents.send('launcher:features-changed');
    }
  }

  private storedPlugin(plugin) {
    return plugin && global.LOCAL_PLUGINS.getLocalPlugins().find((item) => item.name === plugin.name);
  }

  public getFeatures(_arg, _window, event) {
    const plugin = runnerInstance.getPlugin(event.sender);
    return this.storedPlugin(plugin)?.features || plugin?.features || [];
  }

  public utoolsGetFeatures({ data }, window, event) {
    const features = this.getFeatures(null, window, event);
    return features.filter((feature) => feature.dynamic === true &&
      (!Array.isArray(data?.codes) || data.codes.includes(feature.code)));
  }

  private updateFeatures(plugin, features, window) {
    const installed = this.storedPlugin(plugin);
    if (installed) global.LOCAL_PLUGINS.updatePlugin({ ...installed, features });
    plugin.features = features;
    if (installed && !window.isDestroyed()) window.webContents.send('launcher:features-changed');
    if (plugin === this.currentPlugin) {
      window.webContents.executeJavaScript(
        `window.updatePlugin(${JSON.stringify({ currentPlugin: plugin })})`
      ).catch(() => undefined);
    }
    return true;
  }

  public setFeature({ data }, window, event) {
    const plugin = runnerInstance.getPlugin(event.sender);
    const feature = data?.feature;
    if (!plugin || typeof feature?.code !== 'string' || !feature.code.trim() || !Array.isArray(feature.cmds)) return false;
    const features = this.getFeatures(null, window, event);
    const index = features.findIndex((item) => item.code === feature.code);
    const next = [...features];
    const registered = { ...feature, dynamic: index === -1 || features[index].dynamic === true };
    if (index === -1) next.push(registered);
    else next[index] = registered;
    return this.updateFeatures(plugin, next, window);
  }

  public removeFeature({ data }, window, event) {
    const plugin = runnerInstance.getPlugin(event.sender);
    if (!plugin || !data?.code || (typeof data.code !== 'string' && !data.code.type)) return false;
    const matches = typeof data.code === 'string'
      ? (feature) => feature.code === data.code
      : (feature) => feature.code?.type === data.code.type;
    const previous = this.getFeatures(null, window, event);
    const features = previous.filter((feature) => !matches(feature));
    return features.length !== previous.length && this.updateFeatures(plugin, features, window);
  }

  public sendPluginSomeKeyDownEvent({ data: { modifiers, keyCode } }) {
    const code = DECODE_KEY[keyCode];
    if (!code || !runnerInstance.getView()) return;
    if (modifiers.length > 0) {
      runnerInstance.getView().webContents.sendInputEvent({
        type: 'keyDown',
        modifiers,
        keyCode: code,
      });
    } else {
      runnerInstance.getView().webContents.sendInputEvent({
        type: 'keyDown',
        keyCode: code,
      });
    }
  }

  public detachPlugin(e, window) {
    const plugin = this.currentPlugin;
    if (!plugin) return;
    const view = runnerInstance.takeView(window);
    if (!view) return;
    const bounds = window.getBounds();
    this.currentPlugin = null;
    window.webContents.executeJavaScript(`window.getMainInputInfo()`)
      .then((subInput) => detachInstance.init({ ...plugin, subInput }, bounds, view));
    window.webContents.executeJavaScript('window.initRubick()').catch(() => undefined);
  }

  public detachInputChange({ data }, window, event) {
    const view = this.getCurrentWindow(window, event)?.getBrowserView();
    if (view) runnerInstance.executeIn(view.webContents, 'SubInputChange', data);
  }

  public getLocalId() {
    return encodeURIComponent(app.getPath('home'));
  }

  public shellShowItemInFolder({ data }) {
    shell.showItemInFolder(data.path);
    return true;
  }

  public async getFileIcon({ data }) {
    const nativeImage = await app.getFileIcon(data.path, { size: 'normal' });
    return nativeImage.toDataURL();
  }

  public async utoolsGetFileIcon({ data }) {
    const value = data?.path;
    if (typeof value !== 'string' || value.includes('\0')) return '';
    if (path.isAbsolute(value)) return this.getFileIcon({ data }).catch(() => '');
    const dir = await fs.promises.mkdtemp(path.join(app.getPath('temp'), 'rubick-icon-'));
    try {
      const suffix = value.startsWith('.') ? value : path.extname(value);
      const sample = value === 'folder' ? dir : path.join(dir, 'file' + (/^\.[\w+-]{1,24}$/.test(suffix) ? suffix : ''));
      if (sample !== dir) await fs.promises.writeFile(sample, '');
      return await this.getFileIcon({ data: { path: sample } });
    } catch {
      return '';
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  public async utoolsStartDrag({ data }, _window, event) {
    const file = data?.file;
    if (!runnerInstance.getPlugin(event.sender) || typeof file !== 'string' || !path.isAbsolute(file) ||
        !(await fs.promises.stat(file).catch(() => null))?.isFile()) return;
    const icon = await app.getFileIcon(file).catch(() => nativeImage.createFromPath(path.join(__static, 'logo.png')));
    if (!event.sender.isDestroyed()) event.sender.startDrag({ file, icon });
  }

  public shellBeep() {
    shell.beep();
    return true;
  }

  public screenCapture(arg, window) {
    screenCapture(window, (img) => {
      runnerInstance.executeHooks('ScreenCapture', {
        data: img,
      });
    });
  }

  public getCopyFiles() {
    return getCopyFiles();
  }

  public simulateKeyboardTap({ data: { key, modifier } }) {
    if (typeof key !== 'string') return;
    const keys = [key.toLowerCase()];
    // Without OS permissions or a keyboard backend, the copied text remains available.
    const send = Array.isArray(modifier) && modifier.length
      ? ks.sendCombination(modifier.concat(keys))
      : ks.sendKeys(keys);
    Promise.resolve(send).catch(() => undefined);
  }

  public addLocalStartPlugin({ data: { plugin } }, window) {
    window.webContents.executeJavaScript(
      `window.addLocalStartPlugin(${JSON.stringify({
        plugin,
      })})`
    );
  }

  public removeLocalStartPlugin({ data: { plugin } }, window) {
    window.webContents.executeJavaScript(
      `window.removeLocalStartPlugin(${JSON.stringify({
        plugin,
      })})`
    );
  }
}

export default new API();
