const odbc = require('odbc')

async function main() {
  const conn = await odbc.connect(`DSN=CLS;UID=ECALLE;PWD=ECALLE`)
  
  const result = await conn.query(`UPDATE CLS.TINCIDENCIAH 
SET USUCIERRE = USUARIOMOD 
WHERE USUCIERRE IS NULL 
  AND ESTADOINCD IN ('21','23','24','25','99')`)
  
  console.log(`Actualizados: ${result.count || result.updateCount || 'OK'} registros`)
  
  await conn.close()
}

main().catch(e => console.error('Error:', e.message))
