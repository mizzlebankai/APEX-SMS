import { app, BrowserWindow, dialog, shell } from 'electron'

const DEFAULT_PACKAGED_WEB_URL = 'https://apex-sms-ten.vercel.app'
const UPDATE_CHECK_INTERVAL_MS = 60_000

function deployedAssetSignature(html, pageUrl) {
  const tags = html.match(/<(?:script|link)\b[^>]*>/gi) || []
  const assets = tags.flatMap((tag) => {
    const isApplicationScript = /<script\b[^>]*type=["']module["']/i.test(tag)
    const isStylesheet = /<link\b[^>]*rel=["']stylesheet["']/i.test(tag)
    if (!isApplicationScript && !isStylesheet) return []

    const match = tag.match(/\b(?:src|href)=["']([^"']+)["']/i)
    if (!match) return []
    const assetUrl = new URL(match[1], pageUrl)
    return assetUrl.origin === new URL(pageUrl).origin ? [assetUrl.href] : []
  })
  return assets.sort().join('|')
}

async function fetchDeployedAssetSignature(pageUrl) {
  const response = await fetch(pageUrl, {
    cache: 'no-store',
    headers: { 'Cache-Control': 'no-cache' },
    signal: AbortSignal.timeout(10_000),
  })
  if (!response.ok) {
    throw new Error(`Update check returned HTTP ${response.status}.`)
  }
  return deployedAssetSignature(await response.text(), pageUrl)
}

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

  if (app.isPackaged) {
    let loadedAssets = ''
    let promptedAssets = ''
    let isCheckingForUpdate = false

    async function checkForUpdate() {
      if (isCheckingForUpdate || window.isDestroyed()) return
      isCheckingForUpdate = true
      try {
        const latestAssets = await fetchDeployedAssetSignature(webUrl)
        if (
          !latestAssets
          || !loadedAssets
          || latestAssets === loadedAssets
          || latestAssets === promptedAssets
          || window.isDestroyed()
        ) {
          return
        }

        promptedAssets = latestAssets
        const { response } = await dialog.showMessageBox(window, {
          type: 'info',
          buttons: ['Reload now', 'Later'],
          defaultId: 0,
          cancelId: 1,
          title: 'APEX LABS SMS update available',
          message: 'A new version of APEX LABS SMS has been published.',
          detail: 'Reload when ready to use the latest version. Save any work before reloading.',
        })
        if (response === 0 && !window.isDestroyed()) {
          window.webContents.reloadIgnoringCache()
        }
      } catch (error) {
        console.warn('Unable to check for APEX LABS SMS updates:', error)
      } finally {
        isCheckingForUpdate = false
      }
    }

    window.webContents.on('did-finish-load', async () => {
      try {
        const assets = await window.webContents.executeJavaScript(`
          Array.from(document.querySelectorAll(
            'script[type="module"][src], link[rel="stylesheet"][href]'
          ))
            .map((element) => element.src || element.href)
            .filter((url) => new URL(url).origin === location.origin)
            .sort()
            .join('|')
        `)
        if (assets) loadedAssets = assets
      } catch (error) {
        console.warn('Unable to identify the loaded APEX LABS SMS version:', error)
      }
      void checkForUpdate()
    })

    const updateCheckTimer = setInterval(() => {
      void checkForUpdate()
    }, UPDATE_CHECK_INTERVAL_MS)
    window.on('closed', () => clearInterval(updateCheckTimer))
  }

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
