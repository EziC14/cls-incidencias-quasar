const odbc = require('odbc')
const { pickingName, quoteOdbc } = require('./odoo-domain.cjs')

const label = (value) => {
  if (!value) return ''
  if (typeof value === 'object') return value.es_PE || value.es_ES || value.en_US || Object.values(value)[0] || ''
  if (typeof value !== 'string') return String(value)
  if (!value.startsWith('{')) return value
  try { return label(JSON.parse(value)) } catch { return value }
}

async function withOdoo(config, fn) {
  if (!config.password) throw new Error('Configure la contraseña de consulta en Conexión Odoo.')
  const dsn = config.dsn || 'ODOO', database = config.database || 'lasirena000', user = config.user || 'consulta'
  if (![dsn, database, user].every(v => /^[a-zA-Z0-9_ -]+$/.test(v))) throw new Error('Configuración ODBC inválida.')
  const password = /[;{}]/.test(config.password) ? quoteOdbc(config.password) : config.password
  const c = await odbc.connect({
    connectionString: `DSN=${dsn};DATABASE=${database};UID=${user};PWD=${password};`,
    loginTimeout: 10, connectionTimeout: 15
  })
  try {
    await c.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY')
    await c.query("SET LOCAL statement_timeout = '15000ms'")
    return await fn(c)
  } finally {
    await c.query('ROLLBACK').catch(() => {})
    await c.close()
  }
}

async function documents(c, outId, saleId) {
  const guides = await c.query("SELECT name AS number FROM pe_electronic_guide WHERE picking_id=? AND state='sent' ORDER BY id", [outId])
  const out = await c.query("SELECT to_char(scheduled_date AT TIME ZONE 'UTC' AT TIME ZONE 'America/Lima','YYYY-MM-DD') AS date FROM stock_picking WHERE id=?", [outId])
  const invoices = await c.query(`SELECT a.name AS number,to_char(a.invoice_date,'YYYY-MM-DD') AS date
    FROM account_move_stock_picking_rel r JOIN account_move a ON a.id=r.account_move_id
    WHERE r.stock_picking_id=? AND a.state='posted' AND a.move_type='out_invoice' ORDER BY a.id`, [outId])
  // The custom field defines column1=attachment_id for sale.order, column2=order_id for ir.attachment.
  const attachments = await c.query(`SELECT a.id,a.name,a.mimetype,a.file_size FROM attach_purch_sale_rel r
    JOIN ir_attachment a ON a.id=r.order_id WHERE r.attachment_id=? AND a.type='binary' ORDER BY a.id`, [saleId])
  return {
    guide: { number: guides.map(g => g.number).join(', '), date: guides.length ? out[0]?.date || '' : '' },
    invoice: { number: invoices.map(i => i.number).join(', '), date: invoices.map(i => i.date).filter(Boolean).join(', ') },
    attachment: attachments[0] || null
  }
}

async function getPicking(config, search) {
  return withOdoo(config, async c => {
    let picks
    if (search.id) {
      if (!Number.isSafeInteger(search.id) || search.id <= 0) throw new Error('PICK inválido.')
      picks = await c.query('SELECT id,name,state,sale_id,company_id FROM stock_picking WHERE id=?', [search.id])
    } else {
      const key = pickingName(search)
      picks = await c.query(`SELECT id,name,state,sale_id,company_id FROM stock_picking
        WHERE split_part(name,'/',1)=? AND split_part(name,'/',2)='PICK'
        AND ltrim(split_part(name,'/',3),'0')=?`, [key.warehouse, String(key.number)])
    }
    if (!picks.length) throw new Error('PICK no encontrado.')
    if (picks.length !== 1) throw new Error('El número de PICK coincide en varias empresas. Debe resolverse antes de registrar.')
    const pick = picks[0]
    if (!/^\d{2}\/PICK\/\d+$/.test(pick.name) || pick.state !== 'done') throw new Error('Solo se admiten PICK finalizados.')
    const chain = await c.query(`WITH RECURSIVE chain(id) AS (
      SELECT id FROM stock_move WHERE picking_id=?
      UNION SELECT r.move_dest_id FROM stock_move_move_rel r JOIN chain c ON c.id=r.move_orig_id
    ) SELECT DISTINCT p.id,p.name,p.state,t.code FROM chain c JOIN stock_move m ON m.id=c.id
      JOIN stock_picking p ON p.id=m.picking_id JOIN stock_picking_type t ON t.id=p.picking_type_id
      WHERE p.company_id=? AND p.state<>'cancel' ORDER BY p.id`, [pick.id, pick.company_id])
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
    if (!sale || !['sale','done'].includes(sale.state)) throw new Error('El PICK debe estar vinculado a una venta confirmada.')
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
      unit.factor AS unit_factor,sol.product_uom_qty AS sale_qty,sol.price_total,sol.order_id,
      su.factor AS sale_unit_factor
      FROM stock_move m JOIN product_product p ON p.id=m.product_id JOIN product_template t ON t.id=p.product_tmpl_id
      LEFT JOIN product_category cat ON cat.id=t.categ_id LEFT JOIN product_brand b ON b.id=t.product_brand_id
      JOIN uom_uom unit ON unit.id=m.product_uom LEFT JOIN sale_order_line sol ON sol.id=m.sale_line_id
      LEFT JOIN uom_uom su ON su.id=sol.product_uom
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
      if (!m.sale_line_id || m.order_id !== sale.id || !(Number(m.sale_qty)>0)) throw new Error(`El producto ${m.default_code} no tiene una línea de venta válida para calcular su precio.`)
      const key = `${m.sale_line_id}:${m.product_id}:${m.product_uom}`
      if (!grouped.has(key)) grouped.set(key, {
        key,code:m.default_code || '',name:label(m.name),category:m.category || '',brand:m.brand || '',unit:label(m.unit),
        quantity:0,stock:0,purchased:0,untraced:0,purchases:[],
        unitPrice:Number(m.price_total)/Number(m.sale_qty)*Number(m.sale_unit_factor)/Number(m.unit_factor)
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
      version:1,pick:{id:pick.id,name:pick.name,companyId:pick.company_id},out:{id:out.id,name:out.name},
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
module.exports={getPicking,refreshDocuments,attachmentForSale,withOdoo}
