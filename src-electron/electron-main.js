const { app, BrowserWindow, screen, ipcMain, Menu, safeStorage, dialog, shell } = require('electron')
const path = require('path')
const odbc = require('odbc')
const { registerOdoo } = require('./odoo-ipc.cjs')
const { toDb2Text } = require('./db-text.cjs')

let mainWindow
const DB2_SYSTEM = '192.168.1.5'
const DB2_LIBRARY = 'CLS'
const connectionPool = {}
const pendingDb = new Set()
let closing = false
let canQuit = false

function buildConnStr(user, password) {
  return `DRIVER={IBM i Access ODBC Driver};SYSTEM=${DB2_SYSTEM};UID=${user};PWD=${password};DefaultLibraries=${DB2_LIBRARY};Naming=0;CCSID=1208;`
}

const odooIntegration = registerOdoo({ app, ipcMain, safeStorage, dialog, shell, buildConnStr })
function trackDb(operation) {
  if (closing) throw new Error('La aplicación se está cerrando.')
  const promise = operation()
  pendingDb.add(promise)
  return promise.finally(() => pendingDb.delete(promise))
}

async function getConnection(user, password) {
  const key = `${user}:${password}`
  if (connectionPool[key]) {
    try {
      await connectionPool[key].query("SELECT 1 FROM SYSIBM.SYSDUMMY1")
      return connectionPool[key]
    } catch (e) {
      delete connectionPool[key]
    }
  }
  const conn = await odbc.connect(buildConnStr(user, password))
  connectionPool[key] = conn
  return conn
}

ipcMain.handle('db:login', (event, { usuario, clave }) => trackDb(async () => {
  const conn = await getConnection(usuario, clave)
  await conn.query("SELECT * FROM SYSIBM.SYSDUMMY1")
  return { success: true, usuario }
}))

ipcMain.handle('db:query', (event, { sql, params, usuario, clave }) => trackDb(async () => {
  const conn = await getConnection(usuario, clave)
  return await conn.query(sql, (params || []).map(toDb2Text))
}))

const cleanupTimer = setInterval(() => {
  if (pendingDb.size || closing) return
  for (const key of Object.keys(connectionPool)) {
    connectionPool[key].close().catch(() => {})
    delete connectionPool[key]
  }
}, 300000)

app.on('before-quit', event => {
  if (canQuit) return
  event.preventDefault()
  if (closing) return
  closing = true
  clearInterval(cleanupTimer)
  Promise.allSettled([...pendingDb, odooIntegration.shutdown()]).then(async () => {
    await Promise.allSettled(Object.values(connectionPool).map(c => c.close()))
    canQuit = true
    app.quit()
  })
})

async function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize
  mainWindow = new BrowserWindow({
    width: Math.min(1400, width),
    height: Math.min(900, height),
    minWidth: 1024,
    minHeight: 700,
    icon: path.join(__dirname, '..', 'public', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(app.getAppPath(), 'preload', 'electron-preload.cjs')
    },
    frame: true,
    show: false
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://erp.lasirena.com.pe/')) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.split('#')[0] !== mainWindow.webContents.getURL().split('#')[0]) event.preventDefault()
  })

  if (process.env.DEV) {
    mainWindow.loadURL(process.env.APP_URL)
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile('index.html')
  }

  mainWindow.once('ready-to-show', () => mainWindow.show())
  mainWindow.on('closed', () => { mainWindow = null })
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  createWindow()
})
app.on('window-all-closed', () => app.quit())
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
