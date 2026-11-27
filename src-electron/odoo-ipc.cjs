const fs = require('fs/promises')
const path = require('path')
const odbc = require('odbc')
const { randomUUID } = require('crypto')
const source = require('./odoo-source.cjs')
const persistence = require('./odoo-persistence.cjs')
const { withDb2Text } = require('./db-text.cjs')
// La contraseña por defecto de Odoo NO va en el repositorio: se lee de
// src-electron/odoo-defaults.local.cjs (ignorado por git), que se incluye en el exe al compilar.
let localDefaults = {}
try { localDefaults = require('./odoo-defaults.local.cjs') } catch { /* sin archivo local */ }

function registerOdoo({ app,ipcMain,safeStorage,dialog,shell,buildConnStr }) {
  const tickets=new Map()
  const senders=new Set()
  const pending=new Set()
  let stopping=false
  const settingsFile=()=>path.join(app.getPath('userData'),'odoo-connection.json')
  async function config() {
    let data={host:'192.168.1.118',port:5432,database:'lasirena000',user:'consulta'}
    try { data={...data,...JSON.parse(await fs.readFile(settingsFile(),'utf8'))} } catch(e) { if(e.code!=='ENOENT') throw new Error('No se pudo leer la configuración Odoo.') }
    const password=process.env.ODOO_DB_PASSWORD || (data.secret ? safeStorage.decryptString(Buffer.from(data.secret,'base64')) : (localDefaults.password || ''))
    if(process.env.ODOO_DB_PASSWORD && !data.secret && safeStorage.isEncryptionAvailable()) {
      await fs.writeFile(settingsFile(),JSON.stringify({...data,secret:safeStorage.encryptString(password).toString('base64')}),'utf8')
    }
    return {host:data.host || '192.168.1.118',port:Number(data.port || 5432),database:data.database,user:data.user,password}
  }
  async function db(auth,fn) {
    if (!auth?.usuario || !auth?.clave) throw new Error('Inicie sesión en incidencias.')
    const c=await odbc.connect({connectionString:buildConnStr(auth.usuario,auth.clave),loginTimeout:10})
    try {return await fn(withDb2Text(c))} finally {await c.close()}
  }
  async function authorize(auth) { await db(auth,c=>c.query('SELECT 1 FROM SYSIBM.SYSDUMMY1')) }
  async function enrichHistoricalCustomer(auth,snapshot) {
    if(snapshot.flow!=='VTA_HISTORY'||snapshot.customer.code||!snapshot.customer.ruc)return snapshot
    return db(auth,async c=>{
      const ruc=String(snapshot.customer.ruc).trim()
      const rows=await c.query(`SELECT TRIM(C.CLICVE) AS CODE,TRIM(C.CLINOM) AS CUSTOMER,TRIM(C.CLIVEN) AS SELLER_CODE,
        TRIM(V.AGENOM) AS SELLER_NAME FROM SPEED400CS.TCLIE C LEFT JOIN SPEED400CS.TAGEN V ON V.AGECVE=C.CLIVEN
        WHERE TRIM(C.CLIRUC)=? OR TRIM(C.CLNIDE)=? ORDER BY CASE WHEN TRIM(C.CLIRUC)=? THEN 0 ELSE 1 END FETCH FIRST 1 ROW ONLY`,[ruc,ruc,ruc])
      if(!rows[0])throw new Error(`La venta está ${String(snapshot.document?.status||'histórica').toLowerCase()} y no se encontró en SPEED un cliente con RUC ${ruc}.`)
      return {...snapshot,customer:{...snapshot.customer,code:rows[0].CODE,name:snapshot.customer.name||rows[0].CUSTOMER},
        seller:{code:rows[0].SELLER_CODE||'',name:rows[0].SELLER_NAME||snapshot.seller.name}}
    })
  }
  function ticketFor(event,token) {
    const t=tickets.get(token)
    if(!t || t.sender!==event.sender.id || Date.now()-t.created>30*60*1000) throw new Error('La búsqueda venció. Vuelva a buscar el PICK.')
    return t
  }
  function handle(name,fn) {
    ipcMain.handle(`odoo:${name}`,(event,args={})=>{
      if(stopping) throw new Error('La aplicación se está cerrando.')
      const operation=(async()=>{try{return await fn(event,args)} catch(e){
        // Never propagate connection strings, driver diagnostic objects, or passwords.
        if(e.odbcErrors) throw new Error(`No se pudo completar la operación de base de datos (${e.odbcErrors[0]?.state || 'ODBC'}). Revise la conexión o la migración.`)
        throw new Error(e.message || 'Error de integración Odoo.')
      }})()
      pending.add(operation)
      return operation.finally(()=>pending.delete(operation))
    })
  }
  handle('status',async(_,{auth})=>db(auth,async c=>{
    let cfg
    try { cfg=await config() } catch { cfg={host:'192.168.1.118',port:5432,database:'lasirena000',user:'consulta',password:''} }
    return {ready:await persistence.schemaReady(c),configured:!!cfg.password,host:cfg.host,port:cfg.port,database:cfg.database,user:cfg.user}
  }))
  handle('configure',async(_,{auth,settings})=>{
    await db(auth,async c=>{
      const rows=await c.query('SELECT COUNT(*) AS N FROM CLS.TADMIN WHERE USUARIO=?',[auth.usuario])
      if(!Number(rows[0].N)) throw new Error('Solo un administrador puede configurar la conexión.')
    })
    if(!safeStorage.isEncryptionAvailable()) throw new Error('Windows no permite guardar la contraseña cifrada.')
    const cfg={host:settings.host || '192.168.1.118',port:Number(settings.port || 5432),database:settings.database,user:settings.user,password:settings.password}
    await source.withOdoo(cfg,c=>c.query('SELECT 1'))
    await fs.writeFile(settingsFile(),JSON.stringify({host:cfg.host,port:cfg.port,database:cfg.database,user:cfg.user,secret:safeStorage.encryptString(cfg.password).toString('base64')}),'utf8')
    return {ok:true}
  })
  handle('search',async(event,{auth,search})=>{
    await authorize(auth)
    const snapshot=await enrichHistoricalCustomer(auth,await source.getPicking(await config(),search))
    for(const [key,t] of tickets) if(Date.now()-t.created>30*60*1000 || t.sender===event.sender.id) tickets.delete(key)
    const token=randomUUID()
    tickets.set(token,{snapshot,sender:event.sender.id,created:Date.now()})
    if(!senders.has(event.sender.id)) {
      const sender=event.sender.id
      senders.add(sender)
      event.sender.once('destroyed',()=>{senders.delete(sender);for(const [key,t] of tickets)if(t.sender===sender)tickets.delete(key)})
    }
    return {token,snapshot}
  })
  handle('save',async(event,{auth,token,input})=>{
    await authorize(auth)
    const t=ticketFor(event,token)
    const fresh=await source.getPicking(await config(),{id:t.snapshot.pick.id,stage:t.snapshot.stage||'POSTENTREGA'})
    if(JSON.stringify(fresh.lines)!==JSON.stringify(t.snapshot.lines) || fresh.sale.id!==t.snapshot.sale.id) throw new Error('Los datos del PICK cambiaron. Vuelva a buscarlo antes de registrar.')
    return db(auth,c=>persistence.saveIncident(c,input,t.snapshot,auth.usuario))
  })
  handle('snapshot',async(_,{auth,id})=>{
    if(!Number.isSafeInteger(Number(id)) || Number(id)<=0) throw new Error('Incidencia inválida.')
    const saved=await db(auth,c=>persistence.readSnapshot(c,Number(id)))
    if(!saved) return {snapshot:null}
    const evidence=await db(auth,c=>persistence.listEvidence(c,Number(id)))
    if(saved.flow==='VTA_HISTORY') return {snapshot:saved,evidence}
    if(saved.guide.number && saved.guide.date && saved.invoice.number && saved.invoice.date && saved.attachment) return {snapshot:saved,evidence}
    try {
      const docs=await source.refreshDocuments(await config(),saved)
      return {snapshot:await db(auth,c=>persistence.completeDocuments(c,Number(id),docs)),evidence}
    } catch { return {snapshot:saved,evidence,warning:'Se muestran los datos guardados; no se pudieron completar los documentos desde Odoo.'} }
  })
  handle('evidence-list',async(_,{auth,id})=>{
    if(!Number.isSafeInteger(Number(id)) || Number(id)<=0) throw new Error('Incidencia inválida.')
    return db(auth,c=>persistence.listEvidence(c,Number(id)))
  })
  handle('evidence-add',async(_,{auth,id,evidence})=>db(auth,c=>persistence.addEvidence(c,id,evidence,auth.usuario)))
  handle('evidence-delete',async(_,{auth,id,evidenceId})=>db(auth,c=>persistence.deleteEvidence(c,id,evidenceId,auth.usuario)))
  handle('incident-close',async(_,{auth,input})=>{
    return db(auth,c=>persistence.closeIncident(c,input,auth.usuario))
  })
  handle('evidence-download',async(_,{auth,id,evidenceId})=>{
    const file=await db(auth,c=>persistence.readEvidence(c,Number(id),Number(evidenceId)))
    if(!file) throw new Error('No se encontró la evidencia solicitada.')
    const result=await dialog.showSaveDialog({title:'Guardar evidencia',defaultPath:path.basename(file.FILE_NAME).replace(/[<>:"/\\|?*]/g,'_')})
    if(result.canceled) return {canceled:true}
    await fs.writeFile(result.filePath,Buffer.isBuffer(file.CONTENT)?file.CONTENT:Buffer.from(file.CONTENT))
    return {ok:true}
  })
  handle('evidence-open',async(_,{auth,id,evidenceId})=>{
    const incidentId=Number(id),fileId=Number(evidenceId)
    if(!Number.isSafeInteger(incidentId)||incidentId<=0||!Number.isSafeInteger(fileId)||fileId<=0) throw new Error('Adjunto inválido.')
    const file=await db(auth,c=>persistence.readEvidence(c,incidentId,fileId))
    if(!file) throw new Error('No se encontró el adjunto solicitado.')
    const safeName=path.basename(file.FILE_NAME).replace(/[<>:"/\\|?*\x00-\x1F]/g,'_') || `adjunto-${fileId}`
    const previewDir=path.join(app.getPath('temp'),'incidencias-cls-preview')
    await fs.mkdir(previewDir,{recursive:true})
    const previewPath=path.join(previewDir,`${incidentId}-${fileId}-${safeName}`)
    await fs.writeFile(previewPath,Buffer.isBuffer(file.CONTENT)?file.CONTENT:Buffer.from(file.CONTENT))
    const error=await shell.openPath(previewPath)
    if(error) throw new Error(`Windows no pudo abrir el adjunto: ${error}`)
    return {ok:true}
  })
  handle('download',async(event,{auth,token,id})=>{
    await authorize(auth)
    const snapshot=token ? ticketFor(event,token).snapshot : await db(auth,c=>persistence.readSnapshot(c,Number(id)))
    if(!snapshot?.attachment) throw new Error('La venta todavía no tiene una OC adjunta.')
    const a=await source.attachmentForSale(await config(),snapshot.sale.id,snapshot.attachment.id)
    const base='https://erp.lasirena.com.pe'
    // Select the database in an anonymous Odoo session; no application password is sent to the website.
    const cfg=await config()
    let cookie=''
    for(let attempt=0;attempt<3;attempt++) {
      const session=await fetch(`${base}/web/login?db=${encodeURIComponent(cfg.database)}`,{headers:{Cookie:cookie},signal:AbortSignal.timeout(15000),redirect:'manual'})
      const next=session.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')
      if(next)cookie=next
      await session.body?.cancel()
      if(session.ok)break
      if(![302,303].includes(session.status)) throw new Error('No se pudo seleccionar la base en Odoo.')
      // Its proxy redirects to HTTP; repeat the known HTTPS URL with the session instead.
    }
    const response=await fetch(`${base}/web/content/${a.id}?download=true`,{headers:{Cookie:cookie},signal:AbortSignal.timeout(20000),redirect:'error'})
    if(!response.ok || response.headers.get('content-type')?.includes('text/html')) {
      await response.body?.cancel()
      throw new Error('Odoo no permite descargar este adjunto sin sesión web. Abra la venta en Odoo para descargar la OC.')
    }
    const chunks=[];let size=0
    for await(const chunk of response.body){size+=chunk.length;if(size>25*1024*1024) throw new Error('La OC excede el límite de descarga de 25 MB.');chunks.push(chunk)}
    const result=await dialog.showSaveDialog({title:'Guardar OC del cliente',defaultPath:path.basename(a.name).replace(/[<>:"/\\|?*]/g,'_')})
    if(result.canceled) return {canceled:true}
    await fs.writeFile(result.filePath,Buffer.concat(chunks))
    return {ok:true}
  })
  return {async shutdown(){stopping=true;await Promise.allSettled([...pending]);tickets.clear()}}
}
module.exports={registerOdoo}
