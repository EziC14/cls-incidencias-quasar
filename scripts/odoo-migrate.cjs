// Usage: CLS_USER / CLS_PASSWORD in environment, node scripts/odoo-migrate.cjs [--apply]
// Without --apply this only inspects the schema. No credentials are stored here.
const fs=require('fs')
const path=require('path')
const odbc=require('odbc')
const {quoteOdbc}=require('../src-electron/odoo-domain.cjs')

async function main(){
  const user=process.env.CLS_USER,password=process.env.CLS_PASSWORD
  if(!user || !password)throw new Error('Defina CLS_USER y CLS_PASSWORD en el entorno de esta sesión.')
  if(!/^[A-Za-z0-9_]+$/.test(user))throw new Error('Usuario inválido.')
  const c=await odbc.connect(`DSN=CLS;UID=${user};PWD=${/[;{}]/.test(password)?quoteOdbc(password):password};`)
  try{
    const cols=await c.query("SELECT COLUMN_NAME FROM QSYS2.SYSCOLUMNS WHERE TABLE_SCHEMA='CLS' AND TABLE_NAME='TINCIDENCIAH' AND COLUMN_NAME='ORIGIN'")
    const tab=await c.query("SELECT TABLE_NAME FROM QSYS2.SYSTABLES WHERE TABLE_SCHEMA='CLS' AND TABLE_NAME='TINCIDODOO'")
    const report=[]
    for(const name of ['TINCIDENCIAH','TINCIDENCIAD',...(tab.length?['TINCIDODOO']:[])]){
      const r=await c.query(`SELECT JOURNALED FROM TABLE(QSYS2.OBJECT_STATISTICS('CLS','*FILE','${name}')) X`)
      report.push({table:name,journaled:r[0]?.JOURNALED})
    }
    console.log(JSON.stringify({originColumn:!!cols.length,odooTable:!!tab.length,tables:report},null,2))
    if(!process.argv.includes('--apply'))return
    if(cols.length || tab.length)throw new Error('Migración total o parcialmente aplicada. Revise el estado; no se repetirá DDL automáticamente.')
    const sql=fs.readFileSync(path.join(__dirname,'odoo-migration.sql'),'utf8').replace(/^--.*$/gm,'')
    for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean)){
      await c.query(statement)
      console.log('Aplicado:',statement.split('\n')[0].slice(0,100))
    }
    console.log('Migración completada.')
  }finally{await c.close()}
}
main().catch(e=>{console.error(e.odbcErrors?.map(x=>x.message).join('\n') || e.message);process.exitCode=1})
