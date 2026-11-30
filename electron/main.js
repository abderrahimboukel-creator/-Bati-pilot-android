
const { app, BrowserWindow, shell, protocol, net, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const APP_ROOT = path.resolve(__dirname, '..');
const WEB_ROOT = path.join(APP_ROOT, 'www');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'bati-pilot',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

function getSafePath(url) {
  const pathname = decodeURIComponent(new URL(url).pathname);
  const relativePath = pathname.replace(/^\/+/, '');
  const target = path.resolve(WEB_ROOT, relativePath || 'index.html');

  if (target !== WEB_ROOT && !target.startsWith(WEB_ROOT + path.sep)) {
    throw new Error('Invalid application path');
  }

  return target;
}

async function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 900,
    minHeight: 650,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      nativeWindowOpen: true
    }
  });

  win.once('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || url.startsWith('bati-pilot://app/')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true
          }
        }
      };
    }

    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }

    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('bati-pilot://app/')) {
      event.preventDefault();
      if (url.startsWith('https://') || url.startsWith('http://')) {
        shell.openExternal(url);
      }
    }
  });

  win.webContents.session.on('will-download', (event, item) => {
    const suggestedName = item.getFilename();
    const result = dialog.showSaveDialogSync(win, {
      defaultPath: suggestedName
    });

    if (result) {
      item.setSavePath(result);
    } else {
      item.cancel();
    }
  });

  await win.loadURL('bati-pilot://app/index.html');
}

app.whenReady().then(() => {
  const userDataPath = path.join(app.getPath('appData'), 'BatiPilot');
  app.setPath('userData', userDataPath);

  protocol.handle('bati-pilot', async (request) => {
    try {
      const filePath = getSafePath(request.url);

      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        return new Response('Not Found', { status: 404 });
      }

      return net.fetch(pathToFileURL(filePath).toString());
    } catch (error) {
      return new Response('Bad Request', { status: 400 });
    }
  });

  createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

