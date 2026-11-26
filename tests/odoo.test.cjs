const test=require('node:test')
const assert=require('node:assert/strict')
const {pickingName,validateRegistration,fillDocuments,requestKey}=require('../src-electron/odoo-domain.cjs')
const {saveIncident,readEvidence}=require('../src-electron/odoo-persistence.cjs')
const {unitPriceWithTaxes}=require('../src-electron/odoo-source.cjs')
const snapshot={pick:{id:13,name:'03/PICK/00005'},customer:{code:'03208244',name:'Cliente',ruc:'20538428524'},seller:{code:'158',name:'Vendedor'},
  currency:'USD',oc:{number:'OC1'},guide:{number:'',date:''},invoice:{number:'',date:''},
  lines:[{key:'22:1:1',code:'P1',quantity:10,unitPrice:118,brand:'Marca',category:'Categoría completa',unit:'Pieza',purchases:[]}]}
const input=()=>({requestKey:requestKey(),date:'2026-09-24',type:'1',reason:'Producto dañado',responsible:'TEST',contact:{},lines:[{key:'22:1:1',quantity:2}]})
test('normaliza almacén y admite correlativo de hasta cinco dígitos',()=>{assert.deepEqual(pickingName({warehouse:'3',number:'00005'}),{warehouse:'03',number:5});assert.throws(()=>pickingName({warehouse:'03',number:'123456'}));assert.throws(()=>pickingName({warehouse:'03;DROP',number:'5'}))})
test('cantidad parcial calcula importe con impuestos, sin cambiar total OC',()=>{const v=validateRegistration(input(),snapshot);assert.equal(v.total,236);assert.equal(v.lines[0].affected,2);assert.equal(snapshot.lines[0].quantity,10)})
test('rechaza cantidades cero, negativas, excesivas, NaN y más de tres decimales',()=>{for(const q of [0,-1,11,NaN,Infinity,0.0001]){const v=input();v.lines[0].quantity=q;assert.throws(()=>validateRegistration(v,snapshot))}})
test('rechaza producto ajeno y duplicado',()=>{const v=input();v.lines.push({...v.lines[0]});assert.throws(()=>validateRegistration(v,snapshot));v.lines=[{key:'other',quantity:1}];assert.throws(()=>validateRegistration(v,snapshot))})
test('rechaza fecha imposible y contacto truncado',()=>{const v=input();v.date='2026-02-30';assert.throws(()=>validateRegistration(v,snapshot));v.date='2026-09-24';v.contact.name='x'.repeat(151);assert.throws(()=>validateRegistration(v,snapshot))})
test('acepta documentos y correos, y rechaza archivos ejecutables',()=>{const v=input();v.evidence=[{name:'correo.msg',type:'application/vnd.ms-outlook',data:Buffer.from('msg')},{name:'mensaje.eml',type:'',data:Buffer.from('eml')}];const accepted=validateRegistration(v,snapshot).evidence;assert.equal(accepted.length,2);assert.equal(accepted[1].type,'application/octet-stream');v.evidence=[{name:'programa.exe',type:'application/octet-stream',data:Buffer.from('exe')}];assert.throws(()=>validateRegistration(v,snapshot),/formato seguro/)})
test('documentos faltantes se completan; datos de registro permanecen',()=>{const fresh={guide:{number:'G1',date:'2026-09-24'},invoice:{number:'F1',date:'2026-09-24'},attachment:{id:1},lines:[]};const result=fillDocuments(snapshot,fresh);assert.equal(result.guide.number,'G1');assert.deepEqual(result.lines,snapshot.lines);assert.equal(snapshot.guide.number,'')})
test('nunca sustituye documentos existentes ni mezcla fechas de otro documento',()=>{const saved={...snapshot,guide:{number:'G1',date:''},attachment:{id:1}};const result=fillDocuments(saved,{guide:{number:'G2',date:'2026-09-24'},attachment:{id:2}});assert.equal(result.guide.number,'G1');assert.equal(result.guide.date,'');assert.equal(result.attachment.id,1)})
test('completa fecha únicamente para el mismo documento',()=>{const result=fillDocuments({...snapshot,invoice:{number:'F1',date:''}},{invoice:{number:'F1',date:'2026-09-24'}});assert.equal(result.invoice.date,'2026-09-24')})
test('recupera el precio con impuestos de una línea anulada después del movimiento',()=>{
  const price=unitPriceWithTaxes({sale_qty:0,price_total:0,price_unit:2.69,discount:0,excluded_percent_tax:18,excluded_fixed_tax:0,unsupported_taxes:0,sale_unit_factor:1,unit_factor:1})
  assert.equal(price,3.1742)
})
test('mantiene el cálculo normal para líneas de venta vigentes',()=>{
  const price=unitPriceWithTaxes({sale_qty:2,price_total:23.6,sale_unit_factor:1,unit_factor:1})
  assert.equal(price,11.8)
})
test('reconstruye imágenes desde texto hexadecimal sin devolver BLOB al driver',async()=>{
  const original=Buffer.alloc(13001);for(let i=0;i<original.length;i++)original[i]=i%256
  const c={async query(sql){
    if(sql.includes('FILE_NAME'))return [{FILE_NAME:'imagen.png',MIME_TYPE:'image/png',FILE_SIZE:original.length}]
    assert.match(sql,/HEX\(CAST\(SUBSTR/)
    return [{POS:1,CHUNK_HEX:original.subarray(0,12000).toString('hex').toUpperCase()},{POS:12001,CHUNK_HEX:original.subarray(12000).toString('hex').toUpperCase()}]
  }}
  const file=await readEvidence(c,7929,1)
  assert.equal(file.MIME_TYPE,'image/png');assert.deepEqual(file.CONTENT,original)
})

function db({failDetail=false,duplicate=false}={}) {
  const log=[]
  return {log,
    async setIsolationLevel(){},
    async beginTransaction(){log.push('begin')},async commit(){log.push('commit')},async rollback(){log.push('rollback')},
    async query(sql,params=[]){
      assert.equal((sql.match(/\?/g)||[]).length,params.length,`Número de parámetros: ${sql}`)
      if(sql.includes('QSYS2.SYSCOLUMNS'))return [{COLUMN_NAME:'ORIGIN'},{COLUMN_NAME:'SNAPSHOT'},{COLUMN_NAME:'STAGE'},{COLUMN_NAME:'CONTENT'}]
      if(sql.includes('WHERE O.REQUEST_KEY'))return duplicate?[{ID:42}]:[]
      if(sql.includes('SELECT IDTIPO'))return [{IDTIPO:1}]
      if(sql.includes('IDENTITY_VAL_LOCAL'))return [{ID:43}]
      log.push(sql)
      if(failDetail && sql.includes('INSERT INTO CLS.TINCIDENCIAD'))throw new Error('detalle falló')
      return []
    }
  }
}
test('guarda cabecera y detalle actuales y snapshot en una transacción',async()=>{const c=db();const result=await saveIncident(c,input(),snapshot,'TEST');assert.equal(result.id,43);assert.equal(c.log[0],'begin');assert.equal(c.log.at(-1),'commit');assert.equal(c.log.filter(s=>s.includes('INSERT INTO')).length,3)})
test('error en detalle revierte cabecera; nunca confirma parcialmente',async()=>{const c=db({failDetail:true});await assert.rejects(()=>saveIncident(c,input(),snapshot,'TEST'),/detalle falló/);assert(c.log.includes('rollback'));assert(!c.log.includes('commit'))})
test('reintento con misma clave devuelve el mismo correlativo',async()=>{const c=db({duplicate:true});const result=await saveIncident(c,input(),snapshot,'TEST');assert.equal(result.id,42);assert.equal(result.repeated,true);assert(!c.log.includes('begin'))})

const {toDb2Text,withDb2Text}=require('../src-electron/db-text.cjs')
test('convierte texto pegado de Word/Outlook a caracteres que DB2 (CCSID 284) acepta',()=>{
  assert.equal(toDb2Text('Moche, Trujillo – Perú'),'Moche, Trujillo - Perú')
  assert.equal(toDb2Text('“colores varios” ‘ok’…'),'"colores varios" \'ok\'...')
  assert.equal(toDb2Text('A B​C 😀 Ñandú'),'A BC  Ñandú')
  assert.equal(toDb2Text('Línea 1\nLínea 2'),'Línea 1\nLínea 2')
  assert.equal(toDb2Text(12.5),12.5)
})
test('el registro Odoo guarda la dirección con guion largo normalizada',()=>{
  const v=input();v.contact={address:'Carretera Industrial – Moche',name:'Paula “Quiliche”'}
  const r=validateRegistration(v,snapshot)
  assert.equal(r.contact.address,'Carretera Industrial - Moche');assert.equal(r.contact.name,'Paula "Quiliche"')
})
test('la conexión envuelta limpia los parámetros de texto de cada consulta',async()=>{
  let seen;const conn={query:async(sql,params)=>{seen=params;return []},close:async()=>'cerrada'}
  const safe=withDb2Text(conn)
  await safe.query('INSERT',[1,'Trujillo – Perú',null])
  assert.deepEqual(seen,[1,'Trujillo - Perú',null]);assert.equal(await safe.close(),'cerrada')
})
