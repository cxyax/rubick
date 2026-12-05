import { BrowserWindow, ipcMain, nativeTheme, screen } from 'electron';
import localConfig from '../common/initLocalConfig';
import commonConst from '@/common/utils/commonConst';
import path from 'path';
import { WINDOW_MIN_HEIGHT } from '@/common/constans/common';
export default () => {
  let win: any;

  ipcMain.on('detach:service', (event, arg: { type: string }) => {
    const target = BrowserWindow.fromWebContents(event.sender);
    event.returnValue = target && operation[arg.type]?.(target);
  });

  const init = async (pluginInfo, viewInfo, view) => {
    const createWin = await createWindow(pluginInfo, viewInfo, view);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('@electron/remote/main').enable(createWin.webContents);
  };

  const createWindow = async (pluginInfo, viewInfo, view) => {
    const createWin = new BrowserWindow({
      height: viewInfo.height,
      minHeight: WINDOW_MIN_HEIGHT,
      width: viewInfo.width,
      autoHideMenuBar: true,
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 12, y: 21 },
      title: pluginInfo.pluginName,
      resizable: true,
      frame: true,
      show: false,
      enableLargerThanScreen: true,
      backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c28' : '#fff',
      x: viewInfo.x,
      y: viewInfo.y,
      webPreferences: {
        webSecurity: false,
        backgroundThrottling: false,
        contextIsolation: false,
        webviewTag: true,
        devTools: true,
        nodeIntegration: true,
        navigateOnDragDrop: true,
        spellcheck: false,
      },
    });
    if (process.env.WEBPACK_DEV_SERVER_URL) {
      // Load the url of the dev server if in development mode
      createWin.loadURL('http://localhost:8082');
    } else {
      createWin.loadURL(`file://${path.join(__static, './detach/index.html')}`);
    }
    createWin.on('close', () => {
      executeHooks('PluginOut', pluginInfo.source === 'utools' ? true : undefined);
    });
    createWin.on('closed', () => {
      view.webContents?.destroy();
      win = undefined;
    });
    createWin.on('focus', () => {
      win = createWin;
      view && win.webContents?.focus();
    });

    createWin.once('ready-to-show', async () => {
      const config = await localConfig.getConfig();
      const darkMode = config.perf.common.darkMode;
      darkMode &&
        createWin.webContents.executeJavaScript(
          `document.body.classList.add("dark");window.rubick.theme="dark"`
        );
      createWin.setBrowserView(view);
      const [width, height] = createWin.getContentSize();
      view.setBounds({ x: 0, y: WINDOW_MIN_HEIGHT, width, height: Math.max(0, height - WINDOW_MIN_HEIGHT) });
      view.setAutoResize({ width: true, height: true });
      executeHooks('PluginDetach');
      createWin.webContents.executeJavaScript(
        `window.initDetach(${JSON.stringify(pluginInfo)})`
      );
      createWin.show();
    });

    // 最大化设置
    createWin.on('maximize', () => {
      createWin.webContents.executeJavaScript('window.maximizeTrigger()');
      const view = createWin.getBrowserView();
      if (!view) return;
      const display = screen.getDisplayMatching(createWin.getBounds());
      view.setBounds({
        x: 0,
        y: WINDOW_MIN_HEIGHT,
        width: display.workArea.width,
        height: display.workArea.height - WINDOW_MIN_HEIGHT,
      });
    });
    // 最小化
    createWin.on('unmaximize', () => {
      createWin.webContents.executeJavaScript('window.unmaximizeTrigger()');
      const view = createWin.getBrowserView();
      if (!view) return;
      const bounds = createWin.getBounds();
      const display = screen.getDisplayMatching(bounds);
      const width =
        (display.scaleFactor * bounds.width) % 1 == 0
          ? bounds.width
          : bounds.width - 2;
      const height =
        (display.scaleFactor * bounds.height) % 1 == 0
          ? bounds.height
          : bounds.height - 2;
      view.setBounds({
        x: 0,
        y: WINDOW_MIN_HEIGHT,
        width,
        height: height - WINDOW_MIN_HEIGHT,
      });
    });

    createWin.on('page-title-updated', (e) => {
      e.preventDefault();
    });
    createWin.webContents.once('render-process-gone', () => {
      createWin.close();
    });

    if (commonConst.macOS()) {
      createWin.on('enter-full-screen', () => {
        createWin.webContents.executeJavaScript(
          'window.enterFullScreenTrigger()'
        );
      });
      createWin.on('leave-full-screen', () => {
        createWin.webContents.executeJavaScript(
          'window.leaveFullScreenTrigger()'
        );
      });
    }

    view.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      if (!(input.meta || input.control || input.shift || input.alt)) {
        if (input.key === 'Escape') {
          operation.endFullScreen(createWin);
        }
        return;
      }
    });

    const executeHooks = (hook, data?) => {
      if (!view || view.webContents.isDestroyed()) return;
      view.webContents.executeJavaScript(
        `window.rubick?.hooks?.on${hook}?.(${data === undefined ? '' : JSON.stringify(data)})`
      ).catch(() => undefined);
    };
    return createWin;
  };

  const getWindow = () => win;

  const operation = {
    minimize: (target: BrowserWindow) => target.minimize(),
    maximize: (target: BrowserWindow) => target.isMaximized() ? target.unmaximize() : target.maximize(),
    close: (target: BrowserWindow) => target.close(),
    endFullScreen: (target: BrowserWindow) => target.isFullScreen() && target.setFullScreen(false),
  };

  return {
    init,
    getWindow,
  };
};
