// Las columnas de texto de DB2 (CLS) usan CCSID 284 (EBCDIC español), que solo admite
// caracteres Latin-1. Un guion largo, comillas tipográficas o un emoji pegados desde
// Word/Outlook hacen que el driver rechace el INSERT con SQLSTATE 22018.
// Se reemplazan por su equivalente simple y se quitan los que no tienen equivalente.
const REPLACEMENTS = [
  [/[‐-―−﹘﹣－]/g, '-'],
  [/[‘’‚‛′‵]/g, "'"],
  [/[“”„‟″‶]/g, '"'],
  [/…/g, '...'],
  [/[•‣⁃∙●◦]/g, '-'],
  [/[ -   　]/g, ' '],
  [/[​-‍⁠﻿]/g, ''],
  [/€/g, 'EUR'],
  [/™/g, 'TM']
]

function toDb2Text(value) {
  if (typeof value !== 'string') return value
  let s = value.normalize('NFC')
  for (const [pattern, replacement] of REPLACEMENTS) s = s.replace(pattern, replacement)
  // Solo caracteres imprimibles Latin-1 más tabulación y saltos de línea.
  return s.replace(/[^\t\n\r\x20-\x7E\xA0-\xFF]/g, '')
}

// Envuelve una conexión ODBC para limpiar todos los parámetros de texto de sus consultas.
function withDb2Text(conn) {
  return new Proxy(conn, {
    get(target, key) {
      if (key === 'query') {
        return (sql, params, ...rest) => target.query(sql, Array.isArray(params) ? params.map(toDb2Text) : params, ...rest)
      }
      const value = target[key]
      return typeof value === 'function' ? value.bind(target) : value
    }
  })
}

module.exports = { toDb2Text, withDb2Text }
