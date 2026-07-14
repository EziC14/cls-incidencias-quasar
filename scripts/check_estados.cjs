const odbc = require('odbc')
async function main() {
  const conn = await odbc.connect('DSN=CLS;UID=ECALLE;PWD=ECALLE')
  
  let r = await conn.query("SELECT ID, ESTADOINCD, TIPINCD FROM CLS.TINCIDENCIAH WHERE ESTADOINCD = '26'")
  console.log('Total estado 26: ' + r.length)
  r.slice(0, 10).forEach(x => console.log(JSON.stringify(x)))
  
  let count = await conn.query("SELECT COUNT(*) AS C FROM CLS.TINCIDENCIAH WHERE ESTADOINCD = '26'")
  console.log('Count:', count[0].C)
  
  await conn.close()
}
main().catch(e => console.error(e.message))
