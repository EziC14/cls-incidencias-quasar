const { validateRegistration, fillDocuments } = require('./odoo-domain.cjs')
const { SQL_TXN_READ_COMMITTED } = require('odbc')

async function schemaReady(c) {
  const rows = await c.query(`SELECT COLUMN_NAME FROM QSYS2.SYSCOLUMNS WHERE TABLE_SCHEMA='CLS'
    AND ((TABLE_NAME='TINCIDENCIAH' AND COLUMN_NAME='ORIGIN') OR (TABLE_NAME='TINCIDODOO' AND COLUMN_NAME='SNAPSHOT')
      OR (TABLE_NAME='TINCIDEVID' AND COLUMN_NAME='CONTENT'))`)
  return rows.length === 3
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
      OC_NAME,GUIDE_NO,GUIDE_DATE,INVOICE_NO,INVOICE_DATE,SNAPSHOT) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id,input.requestKey,snapshot.pick.id,snapshot.pick.name,snapshot.customer.name,snapshot.seller.name,snapshot.customer.ruc,
      snapshot.oc.number,snapshot.guide.number,snapshot.guide.date,snapshot.invoice.number,snapshot.invoice.date,JSON.stringify(saved)])
    for (const file of v.evidence) {
      await c.query(`INSERT INTO CLS.TINCIDEVID (ID_INDH,FILE_NAME,MIME_TYPE,FILE_SIZE,CONTENT,CREATED_BY)
        VALUES (?,?,?,?,?,?)`,[id,file.name,file.type,file.size,file.data,user])
    }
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
  const rows=await c.query(`SELECT FILE_NAME,MIME_TYPE,FILE_SIZE,CONTENT FROM CLS.TINCIDEVID
    WHERE ID_INDH=? AND ID=?`,[id,evidenceId])
  return rows[0] || null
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
module.exports={schemaReady,saveIncident,readSnapshot,completeDocuments,listEvidence,readEvidence}
