const test=require('node:test')
const assert=require('node:assert/strict')
const {pickingName,validateRegistration,fillDocuments,requestKey}=require('../src-electron/odoo-domain.cjs')
const {saveIncident}=require('../src-electron/odoo-persistence.cjs')
const snapshot={pick:{id:13,name:'03/PICK/00005'},customer:{code:'03208244',name:'Cliente',ruc:'20538428524'},seller:{code:'158',name:'Vendedor'},
  currency:'USD',oc:{number:'OC1'},guide:{number:'',date:''},invoice:{number:'',date:''},
  lines:[{key:'22:1:1',code:'P1',quantity:10,unitPrice:118,brand:'Marca',category:'Categoría completa',unit:'Pieza',purchases:[]}]}
const input=()=>({requestKey:requestKey(),date:'2026-09-24',type:'1',reason:'Producto dañado',responsible:'TEST',contact:{},lines:[{key:'22:1:1',quantity:2}]})
test('normaliza almacén y admite correlativo de hasta cinco dígitos',()=>{assert.deepEqual(pickingName({warehouse:'3',number:'00005'}),{warehouse:'03',number:5});assert.throws(()=>pickingName({warehouse:'03',number:'123456'}));assert.throws(()=>pickingName({warehouse:'03;DROP',number:'5'}))})
test('cantidad parcial calcula importe con impuestos, sin cambiar total OC',()=>{const v=validateRegistration(input(),snapshot);assert.equal(v.total,236);assert.equal(v.lines[0].affected,2);assert.equal(snapshot.lines[0].quantity,10)})
test('rechaza cantidades cero, negativas, excesivas, NaN y más de tres decimales',()=>{for(const q of [0,-1,11,NaN,Infinity,0.0001]){const v=input();v.lines[0].quantity=q;assert.throws(()=>validateRegistration(v,snapshot))}})
test('rechaza producto ajeno y duplicado',()=>{const v=input();v.lines.push({...v.lines[0]});assert.throws(()=>validateRegistration(v,snapshot));v.lines=[{key:'other',quantity:1}];assert.throws(()=>validateRegistration(v,snapshot))})
test('rechaza fecha imposible y contacto truncado',()=>{const v=input();v.date='2026-02-30';assert.throws(()=>validateRegistration(v,snapshot));v.date='2026-09-24';v.contact.name='x'.repeat(151);assert.throws(()=>validateRegistration(v,snapshot))})
test('valida evidencias permitidas y sus límites',()=>{const v=input();v.evidence=[{name:'foto.png',type:'image/png',data:Buffer.from('png')},{name:'video.mp4',type:'video/mp4',data:Buffer.from('mp4')}];assert.equal(validateRegistration(v,snapshot).evidence.length,2);v.evidence[0].type='application/x-msdownload';assert.throws(()=>validateRegistration(v,snapshot),/video MP4/)})
test('documentos faltantes se completan; datos de registro permanecen',()=>{const fresh={guide:{number:'G1',date:'2026-09-24'},invoice:{number:'F1',date:'2026-09-24'},attachment:{id:1},lines:[]};const result=fillDocuments(snapshot,fresh);assert.equal(result.guide.number,'G1');assert.deepEqual(result.lines,snapshot.lines);assert.equal(snapshot.guide.number,'')})
test('nunca sustituye documentos existentes ni mezcla fechas de otro documento',()=>{const saved={...snapshot,guide:{number:'G1',date:''},attachment:{id:1}};const result=fillDocuments(saved,{guide:{number:'G2',date:'2026-09-24'},attachment:{id:2}});assert.equal(result.guide.number,'G1');assert.equal(result.guide.date,'');assert.equal(result.attachment.id,1)})
test('completa fecha únicamente para el mismo documento',()=>{const result=fillDocuments({...snapshot,invoice:{number:'F1',date:''}},{invoice:{number:'F1',date:'2026-09-24'}});assert.equal(result.invoice.date,'2026-09-24')})

function db({failDetail=false,duplicate=false}={}) {
  const log=[]
  return {log,
    async setIsolationLevel(){},
    async beginTransaction(){log.push('begin')},async commit(){log.push('commit')},async rollback(){log.push('rollback')},
    async query(sql,params=[]){
      assert.equal((sql.match(/\?/g)||[]).length,params.length,`Número de parámetros: ${sql}`)
      if(sql.includes('QSYS2.SYSCOLUMNS'))return [{COLUMN_NAME:'ORIGIN'},{COLUMN_NAME:'SNAPSHOT'},{COLUMN_NAME:'CONTENT'}]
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
