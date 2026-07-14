const odbc = require('odbc')

async function main() {
  const conn = await odbc.connect(`DSN=CLS;UID=ECALLE;PWD=ECALLE`)
  
  const rows = await conn.query(`SELECT ID, ESTADOINCD, FECHCIERRE, USUARIOMOD, USUCIERRE
FROM CLS.TINCIDENCIAH 
WHERE USUCIERRE IS NULL 
  AND ESTADOINCD IN ('21','23','24','25','99')
ORDER BY FECHCIERRE DESC`)
  
  console.log(`Total: ${rows.length} registros\n`)
  console.log('ID\tESTADO\tFECHCIERRE\tUSUARIOMOD\tUSUCIERRE')
  console.log('-'.repeat(60))
  for (const r of rows) {
    console.log(`${r.ID}\t${r.ESTADOINCD}\t${r.FECHCIERRE}\t${r.USUARIOMOD || 'NULL'}\t${r.USUCIERRE || 'NULL'}`)
  }
  
  await conn.close()
}

main().catch(e => console.error('Error:', e.message))
