const { validateEvidence, validateRegistration, fillDocuments } = require('./odoo-domain.cjs')
const { SQL_TXN_READ_COMMITTED } = require('odbc')
const { toDb2Text } = require('./db-text.cjs')

async function insertEvidence(c,id,file,user) {
  // IBM i Access can interpret arbitrary binary parameters as character data
  // (SQLSTATE 22018). Hex literals keep the driver away from the file bytes.
  // Keep the generated SQL below the IBM i statement-size limit (hex doubles it).
  const chunkSize=12000
  const first=file.data.subarray(0,chunkSize).toString('hex')
  await c.query(`INSERT INTO CLS.TINCIDEVID
    (ID_INDH,FILE_NAME,MIME_TYPE,FILE_SIZE,CONTENT,CREATED_BY)
    VALUES (?,?,?,?,CAST(X'${first}' AS BLOB(25M)),?)`,[id,file.name,file.type,file.size,user])
  if(file.data.length<=chunkSize)return
  const evidenceId=Number((await c.query('SELECT IDENTITY_VAL_LOCAL() AS ID FROM SYSIBM.SYSDUMMY1'))[0]?.ID)
  if(!Number.isSafeInteger(evidenceId)||evidenceId<=0)throw new Error('No se pudo obtener el identificador del adjunto.')
  for(let position=chunkSize;position<file.data.length;position+=chunkSize){
    const hex=file.data.subarray(position,position+chunkSize).toString('hex')
    await c.query(`UPDATE CLS.TINCIDEVID SET CONTENT=CONTENT CONCAT CAST(X'${hex}' AS BLOB(25M))
      WHERE ID=? AND ID_INDH=?`,[evidenceId,id])
  }
}

async function schemaReady(c) {
  const rows = await c.query(`SELECT COLUMN_NAME FROM QSYS2.SYSCOLUMNS WHERE TABLE_SCHEMA='CLS'
    AND ((TABLE_NAME='TINCIDENCIAH' AND COLUMN_NAME='ORIGIN') OR (TABLE_NAME='TINCIDODOO' AND COLUMN_NAME='SNAPSHOT')
      OR (TABLE_NAME='TINCIDODOO' AND COLUMN_NAME='STAGE') OR (TABLE_NAME='TINCIDEVID' AND COLUMN_NAME='CONTENT'))`)
  return rows.length === 4
}

function parseSnapshot(row) {
  if (!row) return null
  const value = row.SNAPSHOT
  return JSON.parse(Buffer.isBuffer(value) ? value.toString('utf8') : value)
}

async function existing(c, key, user) {
  const rows = await c.query(`SELECT H.ID FROM CLS.TINCIDENCIAH H JOIN CLS.TINCIDODOO O ON O.ID_INDH=H.ID
    WHERE O.REQUEST_KEY=? AND H.USUARIOCREA=?`, [key,user])
  return rows[0]?.ID
}

async function saveIncident(c, input, snapshot, user) {
  await c.setIsolationLevel(SQL_TXN_READ_COMMITTED)
  if (!await schemaReady(c)) throw new Error('Falta aplicar scripts/odoo-migration.sql en la base de incidencias.')
  const previous = await existing(c,input.requestKey,user)
  if (previous) return { id:previous,repeated:true }
  const v = validateRegistration(input,snapshot)
  if (!snapshot.customer.code || snapshot.customer.code.length>10) throw new Error('El cliente de Odoo necesita un código Speed válido (máximo 10 caracteres).')
  if (snapshot.seller.code.length>6 || user.length>15) throw new Error('El código de vendedor o usuario excede el tamaño admitido por Speed.')
  if (!v.responsible) throw new Error('Seleccione un responsable.')
  const saved = { ...snapshot,contact:v.contact,lines:v.lines,total:v.total }
  // Also retain full precision in the snapshot; legacy detail columns have only 3 decimal places.
  await c.beginTransaction()
  try {
    const types = await c.query("SELECT IDTIPO FROM CLS.TINCIDTIPO WHERE IDTIPO=? AND ESTADO=1 AND TIPO='A'",[v.type])
    if (!types.length) throw new Error('El tipo de incidencia ya no está activo.')
    await c.query(`INSERT INTO CLS.TINCIDENCIAH
      (CANAL,CODVEND,CODCLI,PHPVTA,PHNUME,FECHAINCID,MONTDEV,MONEDA,NOMCONTACTO,NUMTLFO,DIRECCONT,EMAILCONT,
       COMENTARIO,TIPINCD,ESTADOINCD,USUARIOCREA,FECHACREA,USRENC,EJERCICIO,PERIODO,ALMACEN,VALE,ORIGIN)
      VALUES ('',?,?,0,0,INTEGER(TO_CHAR(CURRENT DATE,'YYYYMMDD')),?,?,?,?,?,?, ?,?,'22',?,TO_CHAR(CURRENT DATE,'YYYYMMDD'),?,0,0,?,0,'ODOO')`,
    [snapshot.seller.code,snapshot.customer.code,v.total,snapshot.currency==='USD'?'1':'0',
      v.contact.name,v.contact.phone,v.contact.address,v.contact.email,v.reason,v.type,user,v.responsible,snapshot.pick.name.split('/')[0]])
    const ids = await c.query('SELECT IDENTITY_VAL_LOCAL() AS ID FROM SYSIBM.SYSDUMMY1')
    const id = Number(ids[0].ID)
    if (!Number.isSafeInteger(id) || id<=0) throw new Error('No se pudo obtener el correlativo de incidencia.')
    for (let i=0;i<v.lines.length;i++) {
      const l=v.lines[i]
      if (l.code.length>20) throw new Error('Código de producto demasiado largo para la tabla de incidencias.')
      await c.query(`INSERT INTO CLS.TINCIDENCIAD (ID_INDH,ITEMINCD,CODPROD,ARTABC,ARTMAR,PRECPROD,CANTDEV,ARTMED,VALE,CANTVALE)
        VALUES (?,?,?,'',?,?,?,'',0,0)`,[id,i+1,l.code,l.brand.slice(0,20),Number(l.unitPrice.toFixed(3)),l.affected])
    }
    await c.query(`INSERT INTO CLS.TINCIDODOO (ID_INDH,REQUEST_KEY,PICK_ID,PICK_NAME,CLIENT_NAME,SELLER_NAME,CUSTOMER_RUC,
      OC_NAME,GUIDE_NO,GUIDE_DATE,INVOICE_NO,INVOICE_DATE,STAGE,SNAPSHOT) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id,input.requestKey,snapshot.pick.id,snapshot.pick.name,snapshot.customer.name,snapshot.seller.name,snapshot.customer.ruc,
      snapshot.oc.number,snapshot.guide.number,snapshot.guide.date,snapshot.invoice.number,snapshot.invoice.date,
      snapshot.stage||'POSTENTREGA',JSON.stringify(saved)])
    for (const file of v.evidence) await insertEvidence(c,id,file,user)
    await c.commit()
    return { id }
  } catch(e) {
    await c.rollback().catch(()=>{})
    // Handles retries after a lost response and simultaneous requests with the same key.
    const id=await existing(c,input.requestKey,user)
    if (id) return { id,repeated:true }
    throw e
  }
}

async function listEvidence(c,id) {
  return c.query(`SELECT ID,FILE_NAME,MIME_TYPE,FILE_SIZE,CHAR(CREATED_AT) AS CREATED_AT
    FROM CLS.TINCIDEVID WHERE ID_INDH=? ORDER BY ID`,[id])
}

async function readEvidence(c,id,evidenceId) {
  const rows=await c.query(`SELECT FILE_NAME,MIME_TYPE,FILE_SIZE FROM CLS.TINCIDEVID
    WHERE ID_INDH=? AND ID=?`,[id,evidenceId])
  const file=rows[0]
  if(!file)return null
  const size=Number(file.FILE_SIZE)
  if(!Number.isSafeInteger(size)||size<=0||size>50*1024*1024)throw new Error('El tamaño del adjunto no es válido.')
  // IBM i Access can crash its native callback when any binary value is returned,
  // even a bounded VARCHAR FOR BIT DATA. Return hexadecimal text and rebuild the
  // bytes in JavaScript so images and other arbitrary binary files remain stable.
  const chunkSize=12000
  const parts=await c.query(`WITH RECURSIVE OFFSETS(POS) AS (
      VALUES 1 UNION ALL SELECT POS+${chunkSize} FROM OFFSETS WHERE POS+${chunkSize}<=?
    ) SELECT POS,HEX(CAST(SUBSTR(E.CONTENT,POS,${chunkSize}) AS VARCHAR(${chunkSize}) FOR BIT DATA)) AS CHUNK_HEX
    FROM OFFSETS JOIN CLS.TINCIDEVID E ON E.ID=? AND E.ID_INDH=? ORDER BY POS`,[size,evidenceId,id])
  const content=Buffer.concat(parts.map(part=>{
    const remaining=size-(Number(part.POS)-1)
    const expected=Math.min(chunkSize,remaining)
    const hex=String(part.CHUNK_HEX||'').slice(0,expected*2)
    if(hex.length!==expected*2||!/^[0-9A-Fa-f]*$/.test(hex))throw new Error('El adjunto contiene un bloque inválido.')
    return Buffer.from(hex,'hex')
  }))
  if(content.length!==size)throw new Error('No se pudo recuperar el adjunto completo.')
  return {...file,CONTENT:content}
}

async function closeIncident(c,input,user) {
  const id=Number(input.id), type=String(input.tipo || '').trim(), reason=toDb2Text(String(input.motivo || '')).trim()
  if (!Number.isSafeInteger(id) || id<=0) throw new Error('Incidencia inválida.')
  if (!type) throw new Error('Seleccione el tipo de incidencia real.')
  if (!reason || reason.length>200) throw new Error('Ingrese un motivo de cierre de hasta 200 caracteres.')
  if (!user || user.length>20) throw new Error('Usuario de cierre inválido.')
  const evidence=validateEvidence(input.evidence)
  await c.setIsolationLevel(SQL_TXN_READ_COMMITTED)
  await c.beginTransaction()
  try {
    const current=await c.query("SELECT ID FROM CLS.TINCIDENCIAH WHERE ID=? AND ESTADOINCD='34' FOR UPDATE WITH RS",[id])
    if (!current.length) throw new Error('Solo puede cerrar una incidencia que esté En Proceso.')
    await c.query(`UPDATE CLS.TINCIDENCIAH SET ESTADOINCD='21',TIPINCDREAL=?,MOTCIERRE=?,
      FECHCIERRE=TO_CHAR(CURRENT DATE,'YYYYMMDD'),USUCIERRE=?,USUARIOMOD=?,FECHAMOD=TO_CHAR(CURRENT DATE,'YYYYMMDD')
      WHERE ID=? AND ESTADOINCD='34'`,[type,reason,user,user,id])
    for(const file of evidence) await insertEvidence(c,id,file,user)
    await c.commit()
    return {ok:true,evidence:evidence.length}
  } catch(e) { await c.rollback().catch(()=>{}); throw e }
}

async function addEvidence(c,id,rawEvidence,user) {
  id=Number(id)
  if(!Number.isSafeInteger(id)||id<=0) throw new Error('Incidencia inválida.')
  const evidence=validateEvidence(rawEvidence)
  if(!evidence.length) throw new Error('Seleccione al menos un archivo.')
  await c.setIsolationLevel(SQL_TXN_READ_COMMITTED)
  await c.beginTransaction()
  try {
    const current=await c.query(`SELECT H.ID FROM CLS.TINCIDENCIAH H WHERE H.ID=? AND
      (H.ESTADOINCD IN ('22','34') OR (H.ESTADOINCD='21' AND
        (H.USRENC=? OR EXISTS(SELECT 1 FROM CLS.TADMIN A WHERE A.USUARIO=?)))) FOR UPDATE WITH RS`,[id,user,user])
    if(!current.length) throw new Error('Solo el responsable o un administrador puede agregar adjuntos a una incidencia atendida.')
    const totals=await c.query('SELECT COUNT(*) AS N,COALESCE(SUM(FILE_SIZE),0) AS TOTAL FROM CLS.TINCIDEVID WHERE ID_INDH=?',[id])
    if(Number(totals[0].N)+evidence.length>5) throw new Error('La incidencia puede tener como máximo 5 adjuntos.')
    if(Number(totals[0].TOTAL)+evidence.reduce((sum,file)=>sum+file.size,0)>50*1024*1024) throw new Error('Los adjuntos no pueden superar 50 MB en total.')
    for(const file of evidence) await insertEvidence(c,id,file,user)
    await c.commit()
    return {ok:true}
  } catch(e) { await c.rollback().catch(()=>{}); throw e }
}

async function deleteEvidence(c,id,evidenceId,user) {
  id=Number(id);evidenceId=Number(evidenceId)
  if(!Number.isSafeInteger(id)||id<=0||!Number.isSafeInteger(evidenceId)||evidenceId<=0) throw new Error('Adjunto inválido.')
  await c.setIsolationLevel(SQL_TXN_READ_COMMITTED)
  await c.beginTransaction()
  try {
    const current=await c.query(`SELECT H.ID FROM CLS.TINCIDENCIAH H WHERE H.ID=? AND
      (H.ESTADOINCD IN ('22','34') OR (H.ESTADOINCD='21' AND
        (H.USRENC=? OR EXISTS(SELECT 1 FROM CLS.TADMIN A WHERE A.USUARIO=?)))) FOR UPDATE WITH RS`,[id,user,user])
    if(!current.length) throw new Error('Solo el responsable o un administrador puede eliminar adjuntos de una incidencia atendida.')
    const result=await c.query('DELETE FROM CLS.TINCIDEVID WHERE ID_INDH=? AND ID=?',[id,evidenceId])
    if(!Number(result.count)) throw new Error('No se encontró el adjunto.')
    await c.commit()
    return {ok:true}
  } catch(e) { await c.rollback().catch(()=>{}); throw e }
}

async function readSnapshot(c,id) {
  const rows=await c.query('SELECT SNAPSHOT FROM CLS.TINCIDODOO WHERE ID_INDH=?',[id])
  return parseSnapshot(rows[0])
}

async function completeDocuments(c,id,fresh) {
  await c.setIsolationLevel(SQL_TXN_READ_COMMITTED)
  await c.beginTransaction()
  try {
    const rows=await c.query('SELECT SNAPSHOT FROM CLS.TINCIDODOO WHERE ID_INDH=? FOR UPDATE WITH RS',[id])
    const saved=parseSnapshot(rows[0])
    if (!saved) throw new Error('No existe el detalle Odoo de la incidencia.')
    const updated=fillDocuments(saved,fresh)
    if (JSON.stringify(saved)!==JSON.stringify(updated)) {
      await c.query('UPDATE CLS.TINCIDODOO SET GUIDE_NO=?,GUIDE_DATE=?,INVOICE_NO=?,INVOICE_DATE=?,SNAPSHOT=? WHERE ID_INDH=?',
        [updated.guide.number,updated.guide.date,updated.invoice.number,updated.invoice.date,JSON.stringify(updated),id])
    }
    await c.commit()
    return updated
  } catch(e) { await c.rollback().catch(()=>{}); throw e }
}
module.exports={schemaReady,saveIncident,readSnapshot,completeDocuments,listEvidence,readEvidence,closeIncident,addEvidence,deleteEvidence}
