import {
  BrowserView,
  BrowserWindow,
  nativeTheme,
  session,
  WebContents,
} from 'electron';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import commonConst from '@/common/utils/commonConst';
import {
  getUtoolsArchiveFile,
  getUtoolsPluginFolder,
  resolvePluginResource,
} from '@/common/utils/pluginResources';
import { PLUGIN_INSTALL_DIR as baseDir } from '@/common/constans/main';
import { WINDOW_HEIGHT, WINDOW_PLUGIN_HEIGHT } from '@/common/constans/common';
import { isTranslationHub, isVariableNamingPlugin } from '@/common/utils/utoolsCompatibility';

const pluginArchive = (plugin) => path.join(
  getUtoolsPluginFolder(baseDir, plugin.name),
  getUtoolsArchiveFile(plugin.archiveFile)
);

function getPreloadPath(plugin, entry: string) {
  if (!plugin.preload) return undefined;
  if (plugin.source === 'utools')
    return resolvePluginResource(pluginArchive(plugin), plugin.preload);
  if (plugin.name === 'rubick-system-feature' && commonConst.dev()) {
    return path.resolve(__static, '../feature/public/preload.js');
  }
  const pluginPath = path.resolve(baseDir, 'node_modules', plugin.name);
  if (plugin.tplPath) return path.resolve(pluginPath, plugin.preload);
  const directory = entry.startsWith('file:')
    ? path.dirname(fileURLToPath(entry))
    : pluginPath;
  return path.resolve(directory, plugin.preload);
}

function protectLocalPage(
  contents: WebContents,
  root: string,
  template?: string
) {
  const canNavigate = (url: string) => {
    if (template && url.split('#')[0] === template.split('#')[0]) return true;
    try {
      const relative = path.relative(root, fileURLToPath(url));
      return (
        !!relative &&
        !path.isAbsolute(relative) &&
        !relative.split(path.sep).includes('..')
      );
    } catch {
      return false;
    }
  };
  const check = (event, url: string) => {
    if (!canNavigate(url)) event.preventDefault();
  };
  contents.on('will-navigate', check);
  contents.on('will-redirect', check);
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

const isWebUrl = (url: unknown): url is string => typeof url === 'string' && /^https?:\/\//i.test(url);

function protectWebPage(contents: WebContents) {
  const check = (event, url: string) => {
    if (!isWebUrl(url)) event.preventDefault();
  };
  contents.on('will-navigate', check);
  contents.on('will-redirect', check);
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

function protectTranslationWebviews(win: BrowserWindow, pluginName: string) {
  const partition = 'rubick-translation-' + pluginName;
  const guestSession = session.fromPartition(partition);
  guestSession.setPermissionCheckHandler(() => false);
  guestSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  win.webContents.on('will-attach-webview', (event, prefs, params) => {
    if (!isWebUrl(params.src)) return event.preventDefault();
    delete prefs.preload;
    delete params.preload;
    delete params.allowpopups;
    params.partition = partition;
    Object.assign(prefs, {
      session: guestSession,
      partition,
      sandbox: true,
      contextIsolation: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      nodeIntegrationInWorker: false,
      webviewTag: false,
    });
  });
  win.webContents.on('did-attach-webview', (_event, guest) => {
    protectWebPage(guest);
    guest.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape' &&
          !(input.meta || input.control || input.alt || input.shift)) {
        event.preventDefault();
        win.hide();
      }
    });
  });
}

function layoutView(view: BrowserView, window: BrowserWindow) {
  const [width, height] = window.getContentSize();
  view.setBounds({ x: 0, y: WINDOW_HEIGHT, width, height: Math.max(0, height - WINDOW_HEIGHT) });
}

function fitView(view: BrowserView, window: BrowserWindow, plugin) {
  const configured = plugin.pluginSetting?.height;
  const defaultHeight = !plugin.main && plugin.tplPath ? WINDOW_HEIGHT : WINDOW_PLUGIN_HEIGHT;
  const height = typeof configured === 'number' && Number.isFinite(configured)
    ? Math.max(WINDOW_HEIGHT, plugin.source === 'utools' ? WINDOW_HEIGHT + configured : configured || WINDOW_PLUGIN_HEIGHT)
    : defaultHeight;
  const [width] = window.getContentSize();
  window.setContentSize(width, Math.round(height));
  layoutView(view, window);
}

async function executeHook(contents: WebContents, hook: string, ...args: unknown[]) {
  if (contents.isDestroyed()) return;
  const values = args.length === 1 && args[0] === undefined
    ? ''
    : args.map((arg) => JSON.stringify(arg) ?? 'undefined').join(', ');
  await contents.executeJavaScript(`window.rubick?.hooks?.on${hook}?.(${values})`).catch(() => undefined);
}

export default () => {
  let view: BrowserView | undefined;
  const plugins = new WeakMap<WebContents, any>();
  const parents = new WeakMap<WebContents, WebContents>();
  const children = new WeakMap<WebContents, Set<BrowserWindow>>();
  const parked = new Map<string, BrowserView>();
  const attachedWindows = new WeakSet<BrowserWindow>();

  const attachView = (next: BrowserView, window: BrowserWindow) => {
    view = next;
    window.setBrowserView(next);
    layoutView(next, window);
    if (attachedWindows.has(window)) return;
    attachedWindows.add(window);
    // Native BrowserView auto-resize can leave a stale height after setContentSize
    // on macOS. Size from the current content bounds minus the launcher header.
    window.on('resize', () => {
      if (view && window.getBrowserView() === view) layoutView(view, window);
    });
  };

  const destroy = (contents: WebContents) => {
    if (!contents.isDestroyed()) (contents as any).destroy();
  };
  const markLoaded = (next: BrowserView, window: BrowserWindow) => {
    if (view === next && !window.isDestroyed())
      window.webContents.executeJavaScript('window.pluginLoaded()').catch(() => undefined);
  };
  const waitForTranslationPage = async (owner: WebContents) => {
    const child = children.get(owner)?.values().next().value;
    if (!child || child.isDestroyed()) return;
    // v1.3.13 sends the initial text to window.bridge immediately on enter.
    // The child sets it when its UI mounts, after the BrowserWindow is created.
    let timeout: ReturnType<typeof setTimeout>;
    await Promise.race([
      child.webContents.executeJavaScript(`new Promise(resolve => {
        const end = Date.now() + 1000;
        const check = () => window.bridge?.translate || Date.now() >= end ? resolve(true) : setTimeout(check, 20);
        check();
      })`).catch(() => undefined),
      new Promise((resolve) => { timeout = setTimeout(resolve, 1600); }),
    ]).finally(() => clearTimeout(timeout));
  };

  const init = (plugin, window: BrowserWindow) => {
    const reusable = isTranslationHub(plugin) && parked.get(plugin.name);
    if (reusable && !reusable.webContents.isDestroyed()) {
      parked.delete(plugin.name);
      plugins.set(reusable.webContents, plugin);
      attachView(reusable, window);
      fitView(reusable, window, plugin);
      executeHook(reusable.webContents, 'PluginEnter', plugin.ext).then(() => markLoaded(reusable, window));
      return;
    }
    const imported = plugin.source === 'utools';
    const root = imported ? pluginArchive(plugin) : '';
    const localFolder = imported
      ? path.dirname(root)
      : path.resolve(baseDir, 'node_modules', plugin.name);
    const entry =
      imported && plugin.main
        ? pathToFileURL(resolvePluginResource(localFolder, plugin.main)).href
        : plugin.tplPath ||
          plugin.indexPath ||
          pathToFileURL(path.join(localFolder, plugin.main || 'index.html'))
            .href;
    // Existing Rubick dev plugins can supply a dev server entry and a local preload.
    const url =
      !imported && commonConst.dev() && plugin.development
        ? plugin.development
        : entry;
    const ses = session.fromPartition('<' + plugin.name + '>');
    ses.setPreloads([path.join(__static, 'preload.js')]);
    const next = new BrowserView({
      webPreferences: {
        webSecurity: false,
        nodeIntegration: true,
        contextIsolation: false,
        devTools: true,
        webviewTag: !imported,
        preload: getPreloadPath(plugin, entry),
        session: ses,
        defaultFontSize: 14,
        defaultFontFamily: { standard: 'system-ui', serif: 'system-ui' },
        spellcheck: false,
      },
    });
    const contents = next.webContents;
    // Enable the host preload before it runs.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('@electron/remote/main').enable(contents);
    if (imported) protectLocalPage(contents, root, plugin.tplPath);
    plugins.set(contents, plugin);
    attachView(next, window);

    contents.once('dom-ready', async () => {
      if (view !== next || window.isDestroyed()) return;
      fitView(next, window, plugin);
      if (nativeTheme.shouldUseDarkColors) {
        await contents
          .executeJavaScript(
            'document.body.classList.add("dark"); window.rubick.theme = "dark";'
          )
          .catch(() => undefined);
      }
      if (view !== next) return;
      if (imported) {
        await executeHook(contents, 'PluginReady');
        if (isTranslationHub(plugin)) await waitForTranslationPage(contents);
        if (view === next) {
          // Only the hosted list template gets this second, private argument.
          if (!plugin.main && isVariableNamingPlugin(plugin))
            await executeHook(contents, 'PluginEnter', plugin.ext, 'variable-naming');
          else await executeHook(contents, 'PluginEnter', plugin.ext);
        }
      } else {
        await executeHook(contents, 'PluginEnter', plugin.ext);
        if (view === next)
          await executeHook(contents, 'PluginReady', plugin.ext);
      }
      markLoaded(next, window);
    });

    ses.webRequest.onBeforeSendHeaders((details, callback) => {
      callback({ requestHeaders: { referer: '*', ...details.requestHeaders } });
    });
    ses.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          'Access-Control-Allow-Origin': ['*'],
          ...details.responseHeaders,
        },
      });
    });
    contents.loadURL(url).catch(() => {
      if (view === next && !window.isDestroyed()) {
        window.webContents
          .executeJavaScript('window.pluginLoadFailed()')
          .catch(() => undefined);
      }
    });
  };

  const removeView = (window: BrowserWindow, keepChildOwner = false) => {
    if (!view) return;
    const previous = view;
    const contents = previous.webContents;
    const plugin = plugins.get(contents);
    view = undefined;
    window.setBrowserView(null);
    // Translation Hub exits the launcher but its child sends hide/close/pin to this preload.
    if (keepChildOwner && isTranslationHub(plugin) && children.get(contents)?.size) {
      parked.set(plugin.name, previous);
      executeHook(contents, 'PluginOut', false);
      return;
    }
    // Give onPluginOut a chance to finish without blocking the next plugin.
    const timer = setTimeout(() => destroy(contents), 1500);
    executeHook(
      contents,
      'PluginOut',
      plugin?.source === 'utools' ? false : undefined
    ).finally(() => {
      clearTimeout(timer);
      destroy(contents);
    });
  };

  const takeView = (window: BrowserWindow) => {
    const previous = view;
    if (!previous) return;
    view = undefined;
    window.setBrowserView(null);
    return previous;
  };

  const createUtoolsChild = (
    sender: WebContents,
    url: string,
    options: Electron.BrowserWindowConstructorOptions = {}
  ) => {
    const plugin = plugins.get(sender);
    if (plugin?.source !== 'utools' || typeof url !== 'string' || !url) return;
    const remotePage = isWebUrl(url);
    const root = pluginArchive(plugin);
    const prefs = options.webPreferences || {};
    const translation = !remotePage && isTranslationHub(plugin);
    const webviewTag = translation && prefs.webviewTag === true;
    const localPath = (value: string) => resolvePluginResource(root, value);
    let preload: string | undefined;
    let entry = url;
    if (!remotePage) {
      const [, file, search, hash] =
        /^([^?#]+)(\?[^#]*)?(#.*)?$/.exec(url) || [];
      const fileUrl = pathToFileURL(localPath(file));
      if (search) fileUrl.search = search;
      if (hash) fileUrl.hash = hash;
      entry = fileUrl.href;
      preload = prefs.preload ? localPath(prefs.preload) : undefined;
    }
    const win = new BrowserWindow({
      title: plugin.pluginName,
      ...options,
      show: false,
      webPreferences: remotePage
        ? {
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            webSecurity: true,
          }
        : {
            contextIsolation: false,
            nodeIntegration: prefs.nodeIntegration ?? true,
            sandbox: false,
            session: sender.session,
            preload,
            webviewTag,
          },
    });
    if (!remotePage) {
      plugins.set(win.webContents, plugin);
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      require('@electron/remote/main').enable(win.webContents);
      protectLocalPage(win.webContents, root);
      parents.set(win.webContents, sender);
      if (webviewTag) protectTranslationWebviews(win, plugin.name);
      if (translation) {
        const owned = children.get(sender) || new Set<BrowserWindow>();
        owned.add(win);
        children.set(sender, owned);
        win.on('closed', () => {
          owned.delete(win);
          if (owned.size || parked.get(plugin.name)?.webContents !== sender) return;
          parked.delete(plugin.name);
          destroy(sender);
        });
        sender.once('destroyed', () => { if (!win.isDestroyed()) win.destroy(); });
      }
    } else {
      protectWebPage(win.webContents);
    }
    if (options.show !== false) win.once('ready-to-show', () => win.show());
    win.loadURL(entry).catch(() => win.isDestroyed() || win.close());
    return win.id;
  };

  const sendToUtoolsParent = (sender: WebContents, channel: unknown, args: unknown) => {
    const parent = parents.get(sender);
    if (!parent || parent.isDestroyed() || typeof channel !== 'string' || !channel || !Array.isArray(args)) return false;
    parent.send(channel, ...args);
    return true;
  };

  return {
    init,
    getView: () => view,
    getPlugin: (contents: WebContents) => plugins.get(contents),
    removeView,
    takeView,
    createUtoolsChild,
    sendToUtoolsParent,
    executeIn: executeHook,
    executeHooks: (hook: string, data?: unknown) =>
      view && executeHook(view.webContents, hook, data),
  };
};
