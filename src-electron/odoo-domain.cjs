const crypto = require('crypto')
const { toDb2Text } = require('./db-text.cjs')

function pickingName({ warehouse, number }) {
  if (!/^\d{1,2}$/.test(String(warehouse)) || !/^\d{1,5}$/.test(String(number))) {
    throw new Error('Ingrese un almacén de hasta 2 dígitos y un correlativo de hasta 5 dígitos.')
  }
  return { warehouse: String(warehouse).padStart(2, '0'), number: Number(number) }
}

function text(value, max, label) {
  const s = toDb2Text(String(value ?? '')).trim()
  if (s.length > max) throw new Error(`${label}: máximo ${max} caracteres.`)
  return s
}

function validateEvidence(rawEvidence) {
  const files = Array.isArray(rawEvidence) ? rawEvidence : []
  if (files.length > 5) throw new Error('Puede adjuntar como máximo 5 evidencias.')
  let total = 0
  const blockedExtensions = new Set([
    'exe','com','bat','cmd','msi','msp','scr','pif','cpl','jar','ps1','psm1','vbs','vbe',
    'js','jse','wsf','wsh','hta','reg','lnk','scf','sh','bash','apk','app','dmg','iso'
  ])
  const evidence = files.map(file => {
    const name = text(file?.name, 200, 'Nombre de evidencia')
    const type = text(file?.type || 'application/octet-stream', 100, 'Tipo de evidencia').toLowerCase()
    const data = Buffer.from(file?.data || [])
    if (!name || /[\\/\x00-\x1f]/.test(name)) throw new Error('El nombre de una evidencia no es válido.')
    const extension = name.includes('.') ? name.split('.').pop().toLowerCase() : ''
    if (!extension || blockedExtensions.has(extension)) throw new Error(`El archivo ${name} no tiene un formato seguro para adjuntar.`)
    const isVideo = type.startsWith('video/') || ['mp4','mov','avi','mkv','webm','wmv','m4v'].includes(extension)
    const maxSize = isVideo ? 25*1024*1024 : 10*1024*1024
    if (!data.length || data.length > maxSize) throw new Error(`El archivo ${name} debe pesar como máximo ${isVideo ? 25 : 10} MB.`)
    total += data.length
    return {name,type,size:data.length,data}
  })
  if (total > 50*1024*1024) throw new Error('Las evidencias no pueden superar 50 MB en total.')
  return evidence
}

function validateRegistration(input, snapshot) {
  if (!/^[0-9a-f-]{36}$/i.test(input.requestKey || '')) throw new Error('Identificador de registro inválido.')
  const date = String(input.date || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Fecha de incidencia inválida.')
  const type = text(input.type, 2, 'Tipo')
  if (!type) throw new Error('Seleccione el tipo de incidencia.')
  const reason = text(input.reason, 800, 'Motivo')
  if (!reason) throw new Error('Ingrese el motivo de la incidencia.')
  const contact = {
    name: text(input.contact?.name, 150, 'Contacto'),
    phone: text(input.contact?.phone, 9, 'Teléfono'),
    email: text(input.contact?.email, 80, 'Correo'),
    address: text(input.contact?.address, 150, 'Dirección')
  }
  const evidence = validateEvidence(input.evidence)
  if (contact.phone && !/^\d{9}$/.test(contact.phone)) throw new Error('El teléfono debe tener 9 dígitos.')
  if (!Array.isArray(input.lines) || !input.lines.length) throw new Error('Seleccione al menos un producto.')
  const seen = new Set()
  const lines = input.lines.map(selected => {
    const line = snapshot.lines.find(l => l.key === selected.key)
    const quantity = Number(selected.quantity)
    if (!line || seen.has(selected.key)) throw new Error('Producto inválido o repetido.')
    seen.add(selected.key)
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > line.quantity + 0.000001 || Math.abs(quantity * 1000 - Math.round(quantity * 1000)) > 0.000001) throw new Error(`Cantidad inválida para ${line.code}; máximo ${line.quantity}, hasta 3 decimales.`)
    return { ...line, affected: quantity, amount: Math.round(quantity * line.unitPrice * 100) / 100 }
  })
  return { date, type, reason, contact, evidence, responsible: text(input.responsible, 10, 'Responsable'), lines, total: Math.round(lines.reduce((n, l) => n + l.amount, 0) * 100) / 100 }
}

// Never replace a known document (including its date) with a different one.
function fillDocuments(saved, fresh) {
  const result = structuredClone(saved)
  for (const kind of ['guide', 'invoice']) {
    const old = result[kind] || {}, next = fresh[kind] || {}
    if (!old.number && next.number) result[kind] = next
    else if (old.number && old.number === next.number && !old.date && next.date) result[kind] = { ...old, date: next.date }
  }
  if (!result.attachment && fresh.attachment) result.attachment = fresh.attachment
  return result
}

function quoteOdbc(value) { return `{${String(value).replace(/}/g, '}}')}}` }
module.exports = { pickingName, validateEvidence, validateRegistration, fillDocuments, quoteOdbc, requestKey: () => crypto.randomUUID() }
