import {
  globalShortcut,
  nativeTheme,
  BrowserWindow,
  BrowserView,
  ipcMain,
  app,
  Notification,
} from 'electron';
import screenCapture from '@/core/screen-capture';
import localConfig from '@/main/common/initLocalConfig';
import winPosition from './getWinPosition';
import { activateLauncher } from './caretPaste';
import { hideLauncher, launcherIsOpen, showLauncher } from './launcherMotion';
import { uIOhook, UiohookKey } from 'uiohook-napi';

const registerHotKey = (mainWindow: BrowserWindow): void => {
  // 设置开机启动
  const setAutoLogin = async () => {
    const config = await localConfig.getConfig();
    if (app.getLoginItemSettings().openAtLogin !== config.perf.common.start) {
      app.setLoginItemSettings({
        openAtLogin: config.perf.common.start,
        openAsHidden: true,
      });
    }
  };

  const setTheme = async () => {
    mainWindow.webContents.executeJavaScript(`window.rubick.changeTheme()`);
    mainWindow.getBrowserViews().forEach((view: BrowserView) => {
      view.webContents.executeJavaScript(`window.rubick.changeTheme()`);
    });
  };

  // 设置暗黑模式
  const setDarkMode = async () => {
    const config = await localConfig.getConfig();
    const isDark = config.perf.common.darkMode;
    if (isDark) {
      nativeTheme.themeSource = 'dark';
      mainWindow.webContents.executeJavaScript(
        `document.body.classList.add("dark");window.rubick.theme="dark"`
      );
      mainWindow.getBrowserViews().forEach((view: BrowserView) => {
        view.webContents.executeJavaScript(
          `document.body.classList.add("dark");window.rubick.theme="dark"`
        );
      });
    } else {
      nativeTheme.themeSource = 'light';
      mainWindow.webContents.executeJavaScript(
        `document.body.classList.remove("dark");window.rubick.theme="light"`
      );
      mainWindow.getBrowserViews().forEach((view: BrowserView) => {
        view.webContents.executeJavaScript(
          `document.body.classList.remove("dark");window.rubick.theme="light"`
        );
      });
    }
  };

  // 显示主窗口
  function mainWindowPopUp() {
    if (launcherIsOpen(mainWindow)) {
      if (mainWindow.isFocused()) mainWindow.blur();
      hideLauncher(mainWindow);
      return;
    }
    void activateLauncher(mainWindow, () => {
      if (process.platform !== 'darwin') {
        const { x, y } = winPosition.getPosition();
        mainWindow.setAlwaysOnTop(false);
        // Preserve the existing workspace handoff on other window managers.
        // setVisibleOnAllWorkspaces is a no-op on Windows.
        mainWindow.setVisibleOnAllWorkspaces(true);
        mainWindow.focus();
        mainWindow.setVisibleOnAllWorkspaces(false);
        mainWindow.setPosition(x, y);
      }
      showLauncher(mainWindow);
    });
  }

  const init = async () => {
    await setAutoLogin();
    await setDarkMode();
    await setTheme();
    const config = await localConfig.getConfig();
    globalShortcut.unregisterAll();

    // 注册偏好快捷键
    // 处理显示/隐藏快捷键的注册
    const doublePressShortcuts = ['Ctrl+Ctrl', 'Option+Option', 'Shift+Shift', 'Command+Command'];
    const isDoublePressShortcut = doublePressShortcuts.includes(config.perf.shortCut.showAndHidden);
    
    if (isDoublePressShortcut) {
      // 双击快捷键（如 Ctrl+Ctrl）详见 uIOhookRegister 函数实现
    } else {
      // 注册普通快捷键（如 Ctrl+Space、F8 等）
      globalShortcut.register(config.perf.shortCut.showAndHidden, () => {
        mainWindowPopUp();
      });
    }

    // 截图快捷键
    globalShortcut.register(config.perf.shortCut.capture, () => {
      screenCapture(mainWindow, (data) => {
        data &&
          new Notification({
            title: '截图完成',
            body: '截图已存储到系统剪贴板中',
          }).show();
      });
    });

    globalShortcut.register(config.perf.shortCut.quit, () => {
      // mainWindow.webContents.send('init-rubick');
      // mainWindow.show();
    });

    // 注册自定义全局快捷键
    config.global.forEach((sc) => {
      if (!sc.key || !sc.value) return;
      globalShortcut.register(sc.key, () => {
        void activateLauncher(mainWindow, () => mainWindow.webContents.send('global-short-key', sc.value));
      });
    });
  };

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key.toLowerCase() === 'w' &&
        (input.control || input.meta) && !input.alt && !input.shift) {
      event.preventDefault();
      hideLauncher(mainWindow);
    }
  });

  uIOhookRegister(mainWindowPopUp);
  init();
  ipcMain.on('re-register', () => {
    init();
  });
};
export default registerHotKey;

function uIOhookRegister(callback: () => void) {
  let lastModifierPress = Date.now();
  uIOhook.on('keydown', async (uio_event) => {
    const config = await localConfig.getConfig(); // 此处还有优化空间

    if (
      ![
        'Ctrl+Ctrl',
        'Option+Option',
        'Shift+Shift',
        'Command+Command',
      ].includes(config.perf.shortCut.showAndHidden)
    ) {
      return;
    }

    // 双击快捷键，如 Ctrl+Ctrl
    const modifers = config.perf.shortCut.showAndHidden.split('+');
    const showAndHiddenKeyStr = modifers.pop(); // Ctrl
    const keyStr2uioKeyCode = {
      Ctrl: UiohookKey.Ctrl,
      Shift: UiohookKey.Shift,
      Option: UiohookKey.Alt,
      Command: UiohookKey.Comma,
    };

    if (uio_event.keycode === keyStr2uioKeyCode[showAndHiddenKeyStr]) {
      const currentTime = Date.now();
      if (currentTime - lastModifierPress < 300) {
        callback(); // 调用 mainWindowPopUp
      }
      lastModifierPress = currentTime;
    }
  });
  uIOhook.start();
}
