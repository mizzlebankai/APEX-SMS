import { app, BrowserWindow, shell } from 'electron'

const DEFAULT_PACKAGED_WEB_URL = 'https://apex-sms-ten.vercel.app'

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    autoHideMenuBar: true,
    title: 'APEX LABS SMS',
    backgroundColor: '#12324d',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  const configuredUrl = process.env.APEX_SMS_WEB_URL?.trim()
  const webUrl = configuredUrl || (app.isPackaged ? DEFAULT_PACKAGED_WEB_URL : 'http://localhost:5173')
  window.loadURL(webUrl)

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) {
      shell.openExternal(url)
    }
    return { action: 'deny' }
  })
}

app.whenReady().then(createWindow)

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
