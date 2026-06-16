'use strict';

const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

const database = require('../src/db/database');
const finance = require('../src/db/finance');
const backup = require('../src/db/backup');
const ipc = require('./ipc');

const isDev = process.argv.includes('--dev');
let mainWindow = null;

function dbFilePath() {
  return path.join(app.getPath('userData'), 'data', 'club.db');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 850,
    minWidth: 1024,
    minHeight: 680,
    title: 'سیستم مدیریت باشگاه',
    backgroundColor: '#0f172a',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'renderer', 'index.html'));

  // در حالت اسکن سلامت، خطاهای رابط کاربری گزارش و برنامه بسته می‌شود
  if (process.env.CLUB_SMOKE === '1') {
    const errors = [];
    mainWindow.webContents.on('console-message', (e, level, message) => {
      if (level >= 2) errors.push(message);
    });
    mainWindow.webContents.on('did-finish-load', async () => {
      const script = `(async () => {
        const log = [];
        try {
          // ورود
          document.querySelector('#login-form [name=username]').value = 'admin';
          document.querySelector('#login-form [name=password]').value = 'admin';
          document.querySelector('#login-form').dispatchEvent(new Event('submit', { cancelable: true }));
          await new Promise(r => setTimeout(r, 600));
          log.push('login:' + (window.App.user ? 'ok' : 'fail'));
          // پیمایش همه صفحات
          for (const key of ['dashboard','members','attendance','finance','classes','sms','settings']) {
            await Router.go(key);
            await new Promise(r => setTimeout(r, 350));
            log.push(key + ':' + (document.querySelector('#content').children.length > 0 ? 'ok' : 'empty'));
          }
          // تست end-to-end از طریق IPC واقعی (better-sqlite3 در Electron)
          const m = await callApi('members:create', { first_name: 'تست', last_name: 'دود', phone: '09120000099' });
          log.push('create:' + (m.code ? 'ok(' + m.code + ')' : 'fail'));
          // رندر بارکد با JsBarcode
          const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
          svg.id = 'smoke-bc'; document.body.appendChild(svg);
          JsBarcode('#smoke-bc', m.code, { format: 'CODE128' });
          log.push('barcode:' + (svg.querySelectorAll('rect').length > 3 ? 'ok' : 'fail'));
          // اسکن حضور با همان بارکد
          const scan = await callApi('attendance:scan', m.code);
          log.push('scan:' + (scan.ok && scan.action === 'checkin' ? 'ok' : 'fail'));
        } catch (e) { log.push('EXC:' + e.message); }
        return log.join(' | ');
      })()`;
      try {
        const result = await mainWindow.webContents.executeJavaScript(script);
        console.log('SMOKE_NAV: ' + result);
      } catch (e) {
        console.error('SMOKE_NAV_FAIL: ' + e.message);
      }
      setTimeout(() => {
        if (errors.length) { console.error('SMOKE_ERRORS:\n' + errors.join('\n')); process.exit(1); }
        console.log('SMOKE_OK');
        process.exit(0);
      }, 800);
    });
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (isDev) mainWindow.webContents.openDevTools({ mode: 'detach' });
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

app.whenReady().then(() => {
  const dbPath = dbFilePath();

  // اگر بازگردانی در انتظار بود، قبل از باز کردن دیتابیس اعمال شود
  try { backup.applyPendingRestore(dbPath); } catch (e) { console.error(e); }

  database.init(dbPath);

  // به‌روزرسانی وضعیت اشتراک‌های منقضی در هر اجرا
  try { finance.refreshExpired(); } catch (e) { console.error(e); }

  ipc.register({ dbPath, getWindow: () => mainWindow });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  database.close();
  if (process.platform !== 'darwin') app.quit();
});

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT:', err);
});
