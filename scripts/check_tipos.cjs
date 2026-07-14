const odbc = require('odbc')
async function main() {
  const conn = await odbc.connect('DSN=CLS;UID=ECALLE;PWD=ECALLE')
  let r = await conn.query("SELECT * FROM CLS.TINCIDTIPO ORDER BY TIPO, IDTIPO")
  console.log('IDTIPO | DESCTIPO                  | ESTADO | TIPO')
  console.log('-------|---------------------------|--------|-----')
  r.forEach(x => console.log(
    String(x.IDTIPO).padStart(6) + ' | ' +
    (x.DESCTIPO || '').padEnd(25) + ' | ' +
    String(x.ESTADO).padStart(6) + ' | ' +
    (x.TIPO || ' ')
  ))
  await conn.close()
}
main().catch(e => console.error(e.message))
