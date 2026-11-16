const { Client } = require('pg')
const { pickingName } = require('./odoo-domain.cjs')

const label = (value) => {
  if (!value) return ''
  if (typeof value === 'object') return value.es_PE || value.es_ES || value.en_US || Object.values(value)[0] || ''
  if (typeof value !== 'string') return String(value)
  if (!value.startsWith('{')) return value
  try { return label(JSON.parse(value)) } catch { return value }
}

const unitPriceWithTaxes = (line) => {
  const sold = Number(line.sale_qty)
  if (sold > 0) return Number(line.price_total) / sold * Number(line.sale_unit_factor) / Number(line.unit_factor)
  if (sold !== 0 || Number(line.price_total) !== 0 || Number(line.unsupported_taxes) > 0) return null
  const discounted = Number(line.price_unit) * (1 - Number(line.discount || 0) / 100)
  // price_unit already contains taxes configured as included in the price.
  const excluded = discounted * (1 + Number(line.excluded_percent_tax || 0) / 100) + Number(line.excluded_fixed_tax || 0)
  return excluded * Number(line.sale_unit_factor) / Number(line.unit_factor)
}

async function withOdoo(config, fn) {
  if (!config.password) throw new Error('Configure la contraseña de consulta en Conexión Odoo.')
  const host=config.host || '192.168.1.118',port=Number(config.port || 5432),database=config.database || 'lasirena000',user=config.user || 'consulta'
  if(!/^[a-zA-Z0-9_.-]+$/.test(host)||!Number.isInteger(port)||port<1||port>65535||![database,user].every(v=>/^[a-zA-Z0-9_ -]+$/.test(v))) throw new Error('Configuración PostgreSQL inválida.')
  const client=new Client({host,port,database,user,password:config.password,ssl:false,connectionTimeoutMillis:10000,query_timeout:15000,application_name:'incidencias-cls'})
  await client.connect()
  const bind=sql=>{let index=0;return sql.replace(/\?/g,()=>`$${++index}`)}
  const c={query:async(sql,params=[])=>(await client.query(bind(sql),params)).rows}
  try {
    await c.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    await c.query("SET LOCAL statement_timeout = '15000ms'")
    return await fn(c)
  } finally {
    await c.query('ROLLBACK').catch(() => {})
    await client.end()
  }
}

async function documents(c, outId, saleId) {
  const guides = await c.query(`SELECT name AS number,
    to_char(transfer_date AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS document_date
    FROM pe_electronic_guide WHERE picking_id=? AND state='sent' ORDER BY id`, [outId])
  const out = await c.query("SELECT to_char(scheduled_date AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS date FROM stock_picking WHERE id=?", [outId])
  const invoices = await c.query(`SELECT a.name AS number,to_char(a.invoice_date,'YYYY-MM-DD') AS date
    FROM account_move_stock_picking_rel r JOIN account_move a ON a.id=r.account_move_id
    WHERE r.stock_picking_id=? AND a.state='posted' AND a.move_type='out_invoice' ORDER BY a.id`, [outId])
  // The custom field defines column1=attachment_id for sale.order, column2=order_id for ir.attachment.
  const attachments = saleId ? await c.query(`SELECT a.id,a.name,a.mimetype,a.file_size FROM attach_purch_sale_rel r
    JOIN ir_attachment a ON a.id=r.order_id WHERE r.attachment_id=? AND a.type='binary' ORDER BY a.id`, [saleId]) : []
  return {
    guide: { number: guides.map(g => g.number).join(', '), date: guides.length ? out[0]?.date || '' : '',
      documentDate: guides.map(g=>g.document_date).filter(Boolean).join(', ') },
    invoice: { number: invoices.map(i => i.number).join(', '), date: invoices.map(i => i.date).filter(Boolean).join(', ') },
    attachment: attachments[0] || null
  }
}

async function getReaPicking(c, pick, chain) {
  const finals=chain.filter(p=>/^\d{2}\/(?:INT|IN)\/\d+$/.test(p.name) && p.id!==pick.id)
  if(finals.length!==1 || finals[0].state!=='done') throw new Error('El PICK de REA debe tener un único INT relacionado y finalizado.')
  const movement=finals[0]
  const info=(await c.query(`SELECT p.origin,p.partner_id,
    to_char(p.scheduled_date AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS scheduled_date,
    to_char(dest.date_done AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS completed_date,
    rp.name AS destination_name,rp.vat AS ruc,loc.complete_name AS destination_location,
    destination_warehouse.code AS destination_warehouse_code,
    assigned.login AS assigned_login,assigned_partner.name AS assigned_name,cur.name AS currency
    FROM stock_picking p JOIN stock_picking dest ON dest.id=?
    LEFT JOIN res_partner rp ON rp.id=p.partner_id JOIN stock_location loc ON loc.id=dest.location_dest_id
    LEFT JOIN stock_warehouse destination_warehouse ON destination_warehouse.lot_stock_id=dest.location_dest_id
    LEFT JOIN res_users assigned ON assigned.id=p.user_id LEFT JOIN res_partner assigned_partner ON assigned_partner.id=assigned.partner_id
    JOIN res_company company ON company.id=p.company_id JOIN res_currency cur ON cur.id=company.currency_id
    WHERE p.id=?`,[movement.id,pick.id]))[0]
  if(!info?.origin || !/^REA-\d+$/.test(info.origin)) throw new Error('El PICK interno no tiene un documento REA válido.')
  const warehouse=String(info.destination_warehouse_code||info.destination_location||'').split('/')[0].trim().toUpperCase()
  if(!/^[A-Z0-9]{1,4}$/.test(warehouse)) throw new Error('No se pudo identificar el almacén destinatario del REA.')
  const moves=await c.query(`SELECT m.id,m.product_id,m.product_uom,m.quantity,m.sale_price_total,m.sale_price_unit,
    p.default_code,t.name,cat.name AS category,b.name AS brand,unit.name AS unit
    FROM stock_move m JOIN product_product p ON p.id=m.product_id JOIN product_template t ON t.id=p.product_tmpl_id
    LEFT JOIN product_category cat ON cat.id=t.categ_id LEFT JOIN product_brand b ON b.id=t.product_brand_id
    JOIN uom_uom unit ON unit.id=m.product_uom
    WHERE m.picking_id=? AND m.state='done' AND m.quantity>0 ORDER BY m.id`,[pick.id])
  const grouped=new Map()
  for(const m of moves){
    const quantity=Number(m.quantity),total=Number(m.sale_price_total||0)
    const unitPrice=total>0 ? total/quantity : Number(m.sale_price_unit||0)
    const key=`REA:${m.product_id}:${m.product_uom}`
    if(!grouped.has(key))grouped.set(key,{key,code:m.default_code||'',name:label(m.name),category:m.category||'',brand:m.brand||'',unit:label(m.unit),quantity:0,stock:0,purchased:0,untraced:0,purchases:[],unitPrice:0,rea:true,_amount:0})
    const line=grouped.get(key)
    line.quantity+=quantity;line.stock+=quantity;line._amount+=quantity*unitPrice
  }
  if(!grouped.size)throw new Error('El PICK no tiene productos movidos.')
  for(const line of grouped.values()){line.unitPrice=line.quantity ? line._amount/line.quantity : 0;delete line._amount}
  const docs=await documents(c,movement.id,null)
  return {
    version:2,flow:'REA',pick:{id:pick.id,name:pick.name,companyId:pick.company_id},out:{id:movement.id,name:movement.name},
    transfer:{id:movement.id,name:movement.name,destination:info.destination_location,date:info.completed_date},
    sale:{id:null,name:info.origin,date:info.scheduled_date},document:{type:'REA',name:info.origin},
    customer:{id:info.partner_id,code:warehouse.padStart(2,'0'),name:info.destination_name||info.destination_location,ruc:info.ruc||''},
    seller:{code:'',name:info.assigned_name||info.assigned_login||''},currency:info.currency||'PEN',
    oc:{number:'',total:null,date:info.scheduled_date},contact:{name:'',phone:'',email:'',address:''},
    guide:docs.guide,invoice:docs.invoice,attachment:null,lines:[...grouped.values()]
  }
}

async function historicalDocuments(c,outId,saleId=null) {
  const guides=await c.query(`SELECT name AS number,state FROM pe_electronic_guide WHERE picking_id=? ORDER BY id`,[outId])
  const out=(await c.query(`SELECT to_char(scheduled_date AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS scheduled_date,
    to_char(date_done AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS completed_date FROM stock_picking WHERE id=?`,[outId]))[0]
  const invoices=await c.query(`SELECT a.name AS number,to_char(a.invoice_date,'YYYY-MM-DD') AS date,a.state
    FROM account_move_stock_picking_rel r JOIN account_move a ON a.id=r.account_move_id
    WHERE r.stock_picking_id=? AND a.move_type='out_invoice' ORDER BY a.id`,[outId])
  const attachments=saleId?await c.query(`SELECT a.id,a.name,a.mimetype,a.file_size FROM attach_purch_sale_rel r
    JOIN ir_attachment a ON a.id=r.order_id WHERE r.attachment_id=? AND a.type='binary' ORDER BY a.id`,[saleId]):[]
  const guideStatus=guides.some(g=>g.state==='sent')?'Enviada':guides.length?'Cancelada':''
  return {
    guide:{number:guides.map(g=>g.number).join(', '),date:guides.length?out?.completed_date||'':'',status:guideStatus},
    invoice:{number:invoices.map(i=>i.number).join(', '),date:invoices.map(i=>i.date).filter(Boolean).join(', '),status:invoices.map(i=>i.state).join(', ')},
    scheduledDate:out?.scheduled_date||'',attachment:attachments[0]||null
  }
}

async function getHistoricalSalePicking(c,pick,chain,sale=null) {
  const outs=chain.filter(p=>p.code==='outgoing')
  if(outs.length!==1||outs[0].state!=='done')throw new Error('La venta eliminada debe conservar un único OUT relacionado y finalizado.')
  const out=outs[0]
  const info=(await c.query(`SELECT p.origin,p.partner_id,rp.name AS customer,rp.vat AS ruc,
    assigned.login AS assigned_login,assigned_partner.name AS assigned_name,cur.name AS currency
    FROM stock_picking p LEFT JOIN res_partner rp ON rp.id=p.partner_id
    LEFT JOIN res_users assigned ON assigned.id=p.user_id LEFT JOIN res_partner assigned_partner ON assigned_partner.id=assigned.partner_id
    JOIN res_company company ON company.id=p.company_id JOIN res_currency cur ON cur.id=company.currency_id WHERE p.id=?`,[pick.id]))[0]
  if(!info?.origin||!/^VTA-\d+$/.test(info.origin))throw new Error('El PICK no conserva una referencia de venta válida.')
  const moves=await c.query(`SELECT m.product_id,m.product_uom,m.quantity,m.sale_price_total,m.sale_price_unit,
    p.default_code,t.name,cat.name AS category,b.name AS brand,unit.name AS unit
    FROM stock_move m JOIN product_product p ON p.id=m.product_id JOIN product_template t ON t.id=p.product_tmpl_id
    LEFT JOIN product_category cat ON cat.id=t.categ_id LEFT JOIN product_brand b ON b.id=t.product_brand_id
    JOIN uom_uom unit ON unit.id=m.product_uom WHERE m.picking_id=? AND m.state='done' AND m.quantity>0 ORDER BY m.id`,[pick.id])
  const grouped=new Map()
  for(const m of moves){
    const quantity=Number(m.quantity),total=Number(m.sale_price_total||0),unitPrice=total>0?total/quantity:Number(m.sale_price_unit||0)
    const key=`HIST:${m.product_id}:${m.product_uom}`
    if(!grouped.has(key))grouped.set(key,{key,code:m.default_code||'',name:label(m.name),category:m.category||'',brand:m.brand||'',unit:label(m.unit),quantity:0,stock:0,purchased:0,untraced:0,purchases:[],unitPrice:0,historical:true,_amount:0})
    const line=grouped.get(key);line.quantity+=quantity;line.stock+=quantity;line._amount+=quantity*unitPrice
  }
  if(!grouped.size)throw new Error('El PICK no conserva productos movidos.')
  for(const line of grouped.values()){line.unitPrice=line.quantity?line._amount/line.quantity:0;delete line._amount}
  const docs=await historicalDocuments(c,out.id,sale?.id||null)
  const cancelled=Boolean(sale)
  return {version:2,flow:'VTA_HISTORY',historical:true,pick:{id:pick.id,name:pick.name,companyId:pick.company_id},out:{id:out.id,name:out.name},
    sale:{id:sale?.id||null,name:sale?.name||info.origin,date:sale?.date||docs.scheduledDate},document:{type:'VTA',name:sale?.name||info.origin,status:cancelled?'Cancelada':'Eliminada'},
    customer:{id:sale?.partner_id||info.partner_id,code:sale?.customer_code||'',name:sale?.customer||info.customer||'',ruc:sale?.ruc||info.ruc||''},
    seller:{code:sale?.seller_code||'',name:sale?.seller||info.assigned_name||info.assigned_login||''},
    currency:sale?.currency||info.currency||'PEN',oc:{number:sale?.client_order_ref||'',total:cancelled?Number(sale.amount_total||0):null,date:sale?.date||docs.scheduledDate},
    contact:{name:'',phone:'',email:'',address:''},
    guide:docs.guide,invoice:docs.invoice,attachment:docs.attachment,lines:[...grouped.values()]}
}

async function getPreDeliveryPicking(c,pick,chain) {
  if(!['waiting','confirmed','assigned','cancel'].includes(pick.state)) {
    throw new Error('El PICK no se encuentra en una etapa válida de preentrega.')
  }
  const saleId=pick.sale_id
  if(!saleId) throw new Error('El PICK de preentrega debe conservar una venta relacionada.')
  const sale=(await c.query(`SELECT s.id,s.name,s.state,s.company_id,s.partner_id,s.currency_id,s.client_order_ref,
    to_char(s.date_order AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS date,
    s.amount_total,cur.name AS currency,p.name AS customer,p.customer_code,p.vat AS ruc,
    v.name AS seller,u.code AS seller_code
    FROM sale_order s JOIN res_partner p ON p.id=s.partner_id JOIN res_currency cur ON cur.id=s.currency_id
    LEFT JOIN res_users u ON u.id=s.user_id LEFT JOIN res_partner v ON v.id=u.partner_id WHERE s.id=?`,[saleId]))[0]
  if(!sale) throw new Error('El PICK no conserva los datos de su venta.')
  if(!['sale','done','cancel'].includes(sale.state)) throw new Error('La venta todavía no está confirmada.')
  if(!['PEN','USD'].includes(sale.currency)) throw new Error('El módulo de incidencias solo admite PEN y USD.')
  let ocTotal=null
  if(sale.client_order_ref?.trim()) {
    const totals=await c.query(`SELECT currency_id,SUM(amount_total) AS total FROM sale_order
      WHERE company_id=? AND partner_id=? AND btrim(client_order_ref)=? AND state IN ('sale','done','cancel')
      GROUP BY currency_id`,[sale.company_id,sale.partner_id,sale.client_order_ref.trim()])
    if(totals.some(t=>t.currency_id!==sale.currency_id)) throw new Error('La OC tiene ventas en distintas monedas.')
    ocTotal=Number(totals[0]?.total||sale.amount_total||0)
  }
  const moves=await c.query(`SELECT m.id,m.product_id,m.sale_line_id,m.product_uom,m.product_uom_qty,m.procure_method,
    p.default_code,t.name,cat.name AS category,b.name AS brand,unit.name AS unit,unit.factor AS unit_factor,
    sol.product_uom_qty AS sale_qty,sol.price_total,sol.price_unit,sol.discount,sol.order_id,su.factor AS sale_unit_factor,
    COALESCE(tax.excluded_percent_tax,0) AS excluded_percent_tax,
    COALESCE(tax.excluded_fixed_tax,0) AS excluded_fixed_tax,
    COALESCE(tax.unsupported_taxes,0) AS unsupported_taxes
    FROM stock_move m JOIN product_product p ON p.id=m.product_id JOIN product_template t ON t.id=p.product_tmpl_id
    LEFT JOIN product_category cat ON cat.id=t.categ_id LEFT JOIN product_brand b ON b.id=t.product_brand_id
    JOIN uom_uom unit ON unit.id=m.product_uom JOIN sale_order_line sol ON sol.id=m.sale_line_id
    JOIN uom_uom su ON su.id=sol.product_uom
    LEFT JOIN LATERAL (SELECT
      SUM(CASE WHEN at.amount_type='percent' AND NOT at.price_include THEN at.amount ELSE 0 END) AS excluded_percent_tax,
      SUM(CASE WHEN at.amount_type='fixed' AND NOT at.price_include THEN at.amount ELSE 0 END) AS excluded_fixed_tax,
      COUNT(*) FILTER (WHERE at.amount_type NOT IN ('percent','fixed')) AS unsupported_taxes
      FROM account_tax_sale_order_line_rel rel JOIN account_tax at ON at.id=rel.account_tax_id
      WHERE rel.sale_order_line_id=sol.id) tax ON TRUE
    WHERE m.picking_id=? AND m.product_uom_qty>0 ORDER BY m.id`,[pick.id])
  const supplies=await c.query(`WITH RECURSIVE upstream(root_id,id) AS (
    SELECT m.id,r.move_orig_id FROM stock_move m JOIN stock_move_move_rel r ON r.move_dest_id=m.id WHERE m.picking_id=?
    UNION SELECT u.root_id,r.move_orig_id FROM stock_move_move_rel r JOIN upstream u ON u.id=r.move_dest_id
  ) SELECT DISTINCT u.root_id,po.name AS purchase,sp.name AS receipt,src.state,
    CASE WHEN src.state='done' THEN src.quantity/uu.factor ELSE 0 END AS received
    FROM upstream u JOIN stock_move src ON src.id=u.id
    JOIN purchase_order_line pl ON pl.id=src.purchase_line_id JOIN purchase_order po ON po.id=pl.order_id
    LEFT JOIN stock_picking sp ON sp.id=src.picking_id JOIN uom_uom uu ON uu.id=src.product_uom`,[pick.id])
  const grouped=new Map()
  for(const m of moves){
    const unitPrice=unitPriceWithTaxes(m)
    if(m.order_id!==sale.id||unitPrice==null||!Number.isFinite(unitPrice)) throw new Error(`No se pudo calcular el precio de ${m.default_code||'un producto'}.`)
    const quantity=Number(m.product_uom_qty)/Number(m.unit_factor)*Number(m.sale_unit_factor)
    const key=`${m.sale_line_id}:${m.product_id}:${m.product_uom}`
    if(!grouped.has(key)) grouped.set(key,{key,code:m.default_code||'',name:label(m.name),category:m.category||'',brand:m.brand||'',
      unit:label(m.unit),quantity:0,stock:0,purchased:0,untraced:0,purchases:[],unitPrice,reversed:sale.state==='cancel',
      status:sale.state==='cancel'?'Venta cancelada':''})
    const line=grouped.get(key);line.quantity+=quantity
    const related=supplies.filter(s=>s.root_id===m.id)
    if(related.length){
      line.purchased+=quantity
      for(const s of related) line.purchases.push({number:s.purchase,quantity:null,receipts:s.receipt?[s.receipt]:[],status:s.state})
    }else if(m.procure_method==='make_to_stock') line.stock+=quantity
    else line.untraced+=quantity
  }
  if(!grouped.size) throw new Error('El PICK no tiene productos previstos para la entrega.')
  for(const line of grouped.values()){
    const unique=new Map()
    for(const p of line.purchases){
      const old=unique.get(p.number)
      if(old){old.receipts=[...new Set([...old.receipts,...p.receipts])];old.status=old.status==='done'?'done':p.status}
      else unique.set(p.number,p)
    }
    line.purchases=[...unique.values()]
  }
  const out=chain.find(p=>p.code==='outgoing')||null
  const docs=await documents(c,out?.id||pick.id,sale.id)
  return {version:3,flow:'PREDELIVERY',stage:'PREENTREGA',
    pick:{id:pick.id,name:pick.name,companyId:pick.company_id,state:pick.state},
    out:{id:out?.id||null,name:out?.name||'Pendiente',state:out?.state||''},
    sale:{id:sale.id,name:sale.name,date:sale.date,state:sale.state},document:{type:'VTA',name:sale.name,status:sale.state},
    customer:{id:sale.partner_id,code:sale.customer_code||'',name:sale.customer,ruc:sale.ruc||''},
    seller:{code:sale.seller_code||'',name:sale.seller||''},currency:sale.currency,
    oc:{number:sale.client_order_ref||'',total:ocTotal??Number(sale.amount_total||0),date:sale.date},
    contact:{name:'',phone:'',email:'',address:''},guide:docs.guide,invoice:docs.invoice,attachment:docs.attachment,
    lines:[...grouped.values()]}
}

async function getPicking(config, search) {
  return withOdoo(config, async c => {
    let picks
    if (search.id) {
      if (!Number.isSafeInteger(search.id) || search.id <= 0) throw new Error('PICK inválido.')
      picks = await c.query('SELECT id,name,state,sale_id,company_id,origin FROM stock_picking WHERE id=?', [search.id])
    } else {
      const key = pickingName(search)
      picks = await c.query(`SELECT id,name,state,sale_id,company_id,origin FROM stock_picking
        WHERE split_part(name,'/',1)=? AND split_part(name,'/',2)='PICK'
        AND ltrim(split_part(name,'/',3),'0')=?`, [key.warehouse, String(key.number)])
    }
    if (!picks.length) throw new Error('PICK no encontrado.')
    if (picks.length !== 1) throw new Error('El número de PICK coincide en varias empresas. Debe resolverse antes de registrar.')
    const pick = picks[0]
    if (!/^\d{2}\/PICK\/\d+$/.test(pick.name)) throw new Error('El documento no corresponde a un PICK.')
    const chain = await c.query(`WITH RECURSIVE chain(id) AS (
      SELECT id FROM stock_move WHERE picking_id=?
      UNION SELECT r.move_dest_id FROM stock_move_move_rel r JOIN chain c ON c.id=r.move_orig_id
    ) SELECT DISTINCT p.id,p.name,p.state,t.code FROM chain c JOIN stock_move m ON m.id=c.id
      JOIN stock_picking p ON p.id=m.picking_id JOIN stock_picking_type t ON t.id=p.picking_type_id
      WHERE p.company_id=? AND p.state<>'cancel' ORDER BY p.id`, [pick.id, pick.company_id])
    if(search.stage==='PREENTREGA') return getPreDeliveryPicking(c,pick,chain)
    if(pick.state!=='done') throw new Error('Solo se admiten PICK finalizados en postentrega.')
    if(/^REA-\d+$/.test(String(pick.origin||'')) || (!pick.sale_id && chain.some(p=>/^\d{2}\/(?:INT|IN)\/\d+$/.test(p.name)))) return getReaPicking(c,pick,chain)
    if(!pick.sale_id && /^VTA-\d+$/.test(String(pick.origin||''))) return getHistoricalSalePicking(c,pick,chain)
    const outs = chain.filter(p => p.code === 'outgoing')
    if (outs.length !== 1 || outs[0].state !== 'done') throw new Error('El PICK debe tener un único OUT relacionado y finalizado.')
    const out = outs[0]
    const sales = await c.query(`SELECT s.id,s.name,s.state,s.company_id,s.partner_id,s.currency_id,s.client_order_ref,
      to_char(s.date_order AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS date,
      s.amount_total,cur.name AS currency,cur.decimal_places,
      p.name AS customer,p.customer_code,p.vat AS ruc,v.name AS seller,u.code AS seller_code,
      COALESCE(contact.name,ship.name) AS contact_name,
      COALESCE(NULLIF(contact.mobile,''),NULLIF(contact.phone,''),NULLIF(ship.mobile,''),ship.phone,'') AS contact_phone,
      COALESCE(NULLIF(contact.email,''),ship.email,'') AS contact_email,concat_ws(' ',ship.street,ship.street2,ship.city) AS contact_address
      FROM sale_order s JOIN res_partner p ON p.id=s.partner_id JOIN res_currency cur ON cur.id=s.currency_id
      LEFT JOIN res_users u ON u.id=s.user_id LEFT JOIN res_partner v ON v.id=u.partner_id
      LEFT JOIN res_partner ship ON ship.id=s.partner_shipping_id
      LEFT JOIN res_partner contact ON contact.id=s.contact_id WHERE s.id=?`, [pick.sale_id])
    const sale = sales[0]
    if (!sale) throw new Error('El PICK no conserva los datos de su venta.')
    if (sale.state==='cancel') return getHistoricalSalePicking(c,pick,chain,sale)
    if (!['sale','done'].includes(sale.state)) throw new Error('El PICK debe estar vinculado a una venta confirmada o cancelada con movimientos finalizados.')
    if (!['PEN','USD'].includes(sale.currency)) throw new Error('El módulo de incidencias actual solo admite PEN y USD.')
    let ocTotal = null
    if (sale.client_order_ref?.trim()) {
      const totals = await c.query(`SELECT currency_id,SUM(amount_total) AS total FROM sale_order
        WHERE company_id=? AND partner_id=? AND btrim(client_order_ref)=? AND state IN ('sale','done')
        GROUP BY currency_id`, [sale.company_id,sale.partner_id,sale.client_order_ref.trim()])
      if (totals.some(t => t.currency_id !== sale.currency_id)) throw new Error('La OC tiene ventas en distintas monedas. Corrija la OC antes de registrar.')
      ocTotal = Number(totals[0]?.total || 0)
    }
    const moves = await c.query(`SELECT m.id,m.product_id,m.sale_line_id,m.product_uom,m.quantity,m.procure_method,
      m.purchase_line_id,p.default_code,t.name,cat.name AS category,b.name AS brand,unit.name AS unit,
      unit.factor AS unit_factor,sol.product_uom_qty AS sale_qty,sol.price_total,sol.price_unit,sol.discount,sol.order_id,
      su.factor AS sale_unit_factor,
      COALESCE(tax.excluded_percent_tax,0) AS excluded_percent_tax,
      COALESCE(tax.excluded_fixed_tax,0) AS excluded_fixed_tax,
      COALESCE(tax.unsupported_taxes,0) AS unsupported_taxes
      FROM stock_move m JOIN product_product p ON p.id=m.product_id JOIN product_template t ON t.id=p.product_tmpl_id
      LEFT JOIN product_category cat ON cat.id=t.categ_id LEFT JOIN product_brand b ON b.id=t.product_brand_id
      JOIN uom_uom unit ON unit.id=m.product_uom LEFT JOIN sale_order_line sol ON sol.id=m.sale_line_id
      LEFT JOIN uom_uom su ON su.id=sol.product_uom
      LEFT JOIN LATERAL (SELECT
        SUM(CASE WHEN at.amount_type='percent' AND NOT at.price_include THEN at.amount ELSE 0 END) AS excluded_percent_tax,
        SUM(CASE WHEN at.amount_type='fixed' AND NOT at.price_include THEN at.amount ELSE 0 END) AS excluded_fixed_tax,
        COUNT(*) FILTER (WHERE at.amount_type NOT IN ('percent','fixed')) AS unsupported_taxes
        FROM account_tax_sale_order_line_rel rel JOIN account_tax at ON at.id=rel.account_tax_id
        WHERE rel.sale_order_line_id=sol.id) tax ON TRUE
      WHERE m.picking_id=? AND m.state='done' AND m.quantity>0 ORDER BY m.id`, [pick.id])
    const allReceipts = await c.query(`WITH RECURSIVE upstream(root_id,id) AS (
      SELECT m.id,r.move_orig_id FROM stock_move m JOIN stock_move_move_rel r ON r.move_dest_id=m.id WHERE m.picking_id=?
      UNION SELECT c.root_id,r.move_orig_id FROM stock_move_move_rel r JOIN upstream c ON c.id=r.move_dest_id
    ) SELECT a.root_id,src.id,src.state,src.quantity,uu.factor,po.name AS purchase,sp.name AS receipt,
      (SELECT COUNT(*)::integer FROM stock_move_move_rel r WHERE r.move_orig_id=src.id) AS destinations
      FROM upstream a JOIN stock_move root ON root.id=a.root_id JOIN stock_move src ON src.id=a.id
      JOIN purchase_order_line pl ON pl.id=src.purchase_line_id JOIN purchase_order po ON po.id=pl.order_id
      JOIN stock_picking sp ON sp.id=src.picking_id JOIN uom_uom uu ON uu.id=src.product_uom
      JOIN stock_location loc ON loc.id=src.location_id
      WHERE src.product_id=root.product_id AND loc.usage='supplier' AND src.state='done'`, [pick.id])
    const grouped = new Map()
    for (const m of moves) {
      const unitPrice = unitPriceWithTaxes(m)
      if (!m.sale_line_id || m.order_id !== sale.id || unitPrice == null || !Number.isFinite(unitPrice)) throw new Error(`El producto ${m.default_code} no tiene una línea de venta válida para calcular su precio.`)
      const reversed = Number(m.sale_qty) === 0 && Number(m.price_total) === 0
      const key = `${m.sale_line_id}:${m.product_id}:${m.product_uom}`
      if (!grouped.has(key)) grouped.set(key, {
        key,code:m.default_code || '',name:label(m.name),category:m.category || '',brand:m.brand || '',unit:label(m.unit),
        quantity:0,stock:0,purchased:0,untraced:0,purchases:[],
        unitPrice,reversed,status:reversed ? 'Línea anulada/devuelta' : ''
      })
      const line = grouped.get(key)
      const quantity = Number(m.quantity)
      line.quantity += quantity
      const receipts = allReceipts.filter(r=>r.root_id===m.id)
      if (!receipts.length) {
        if (m.procure_method === 'make_to_stock') line.stock += quantity
        else line.untraced += quantity
        continue
      }
      const byPO = new Map()
      for (const r of receipts) {
        const entry = byPO.get(r.purchase) || { number:r.purchase,received:0,receipts:[],exclusive:true }
        entry.received += Number(r.quantity)/Number(r.factor)*Number(m.unit_factor)
        entry.receipts.push(r.receipt)
        entry.exclusive &&= r.destinations === 1
        byPO.set(r.purchase,entry)
      }
      const supply = [...byPO.values()]
      const received = supply.reduce((sum,p)=>sum+p.received,0)
      // Relations have no per-edge quantity. Do not invent FIFO allocations when receipts are shared.
      const exact = supply.length === 1 && received >= quantity - 0.000001
        || supply.every(p=>p.exclusive) && Math.abs(received-quantity)<0.000001
      if (exact) line.purchased += quantity
      else line.untraced += quantity
      for (const p of supply) line.purchases.push({ number:p.number,quantity:exact ? (supply.length===1 ? quantity : p.received) : null,receipts:p.receipts })
    }
    if (!grouped.size) throw new Error('El PICK no tiene productos movidos.')
    for (const line of grouped.values()) {
      const purchases = new Map()
      for (const p of line.purchases) {
        const prev = purchases.get(p.number)
        if (!prev) purchases.set(p.number,p)
        else { prev.quantity = prev.quantity == null || p.quantity == null ? null : prev.quantity+p.quantity; prev.receipts = [...new Set([...prev.receipts,...p.receipts])] }
      }
      line.purchases = [...purchases.values()]
    }
    return {
      version:1,stage:'POSTENTREGA',pick:{id:pick.id,name:pick.name,companyId:pick.company_id},out:{id:out.id,name:out.name},
      sale:{id:sale.id,name:sale.name,date:sale.date},customer:{id:sale.partner_id,code:sale.customer_code || '',name:sale.customer,ruc:sale.ruc || ''},
      seller:{code:sale.seller_code || '',name:sale.seller || ''},currency:sale.currency,
      oc:{number:sale.client_order_ref || '',total:ocTotal,date:sale.date},
      contact:{name:sale.contact_name || '',phone:sale.contact_phone || '',email:sale.contact_email || '',address:sale.contact_address || ''},
      ...await documents(c,out.id,sale.id),lines:[...grouped.values()]
    }
  })
}

async function refreshDocuments(config, snapshot) {
  return withOdoo(config,c=>documents(c,snapshot.out.id,snapshot.sale.id))
}

async function attachmentForSale(config,saleId,attachmentId) {
  return withOdoo(config,async c=>{
    const rows=await c.query(`SELECT a.id,a.name,a.mimetype,a.file_size,a.public FROM attach_purch_sale_rel r
      JOIN ir_attachment a ON a.id=r.order_id WHERE r.attachment_id=? AND a.id=? AND a.type='binary'`,[saleId,attachmentId])
    if (!rows[0]) throw new Error('El adjunto no pertenece a la venta.')
    return rows[0]
  })
}
module.exports={getPicking,refreshDocuments,attachmentForSale,withOdoo,unitPriceWithTaxes}
