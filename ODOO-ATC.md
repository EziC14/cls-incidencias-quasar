# Registro ATC Odoo

El registro conserva `CLS.TINCIDENCIAH` y `CLS.TINCIDENCIAD`, sus correlativos y el flujo existente. `ORIGIN` identifica SPEED u ODOO. Las incidencias anteriores y las nuevas de Speed reciben SPEED por defecto.

`CLS.TINCIDODOO`, vinculada por `ID_INDH`, conserva datos que no caben en el esquema histórico: nombre del PICK, cliente y vendedor de Odoo, RUC, documentos, categorías completas, cantidades por compra y una copia de los datos consultados. Los precios y cantidades de incidencia no se recalculan al abrirla. Solo se completan números/fechas documentales y el adjunto si faltaban; los documentos existentes nunca se sustituyen.

`CLS.TINCIDEVID` conserva hasta cinco evidencias por incidencia (JPG, PNG, WEBP, PDF o video MP4). Imágenes y PDF admiten hasta 10 MB, los videos hasta 25 MB y el conjunto hasta 50 MB. La tabla usa el mismo journal que cabecera, detalle y datos Odoo, por lo que los archivos forman parte de la misma transacción del registro.

## Preparación

1. Revisar `scripts/odoo-migration.sql` con el administrador de IBM i, respaldar las tablas y ejecutarlo una sola vez. Añade ORIGIN, crea TINCIDODOO y activa journaling en las tres tablas. El journaling es necesario para que cabecera, detalle y datos Odoo se confirmen o reviertan juntos. Los receptores deben incluirse en la política de operación y respaldos; no se borran automáticamente.
2. Alternativamente, el administrador puede definir `CLS_USER` y `CLS_PASSWORD` en su sesión de terminal y ejecutar `node scripts/odoo-migrate.cjs` para inspeccionar, y agregar `--apply` para aplicar. El script no admite repetir automáticamente una migración parcial.
3. Abrir la aplicación con `npm run dev` (Electron). La versión SPA por sí sola no tiene acceso a ODBC.
4. Entrar con el usuario habitual de Speed. La conexión usa automáticamente el DSN `ODOO`, base `lasirena000` y usuario de consulta configurados en el equipo; el formulario no muestra controles de conexión. La contraseña se guarda mediante Electron safeStorage (cifrado de Windows) en el perfil local, nunca en el repositorio ni localStorage. Para pruebas también se admite `ODOO_DB_PASSWORD` en el entorno de arranque; se guarda cifrada al consultar la configuración por primera vez.

La búsqueda se puede probar sin migración; el guardado está deshabilitado hasta preparar la base. PostgreSQL se abre siempre en transacción de solo lectura con límite de tiempo por consulta. La integración no instala módulos, no modifica Odoo y no requiere una segunda cuenta del usuario final.

## Prueba funcional

- Buscar almacén `03`, operación PICK y correlativo `00005`. Debe mostrar PICK/PACK/OUT finalizados, VTA-00000005, OC 4400693718, USD 25,143.63 y 8 piezas abastecidas desde stock.
- Buscar `03/PICK/00010`: 5 unidades abastecidas por OC-00001146, recepción 03/IN/00850.
- Desde el detalle de la incidencia guardada, Descargar OC: selecciona la base en una sesión HTTPS anónima y descarga únicamente un adjunto asociado a esa venta. Si Odoo restringe el archivo, se muestra un error y un acceso a la venta para entrar con la sesión web habitual. No se hacen públicos los adjuntos ni se eluden permisos.
- Marcar un producto y pulsar Agregar (o Todo y Agregar), indicar una cantidad parcial, completar tipo, responsable, fecha y motivo. Confirmar que el monto afectado usa el precio de la línea de venta con descuentos e impuestos, separado del total OC.
- Guardar: debe aparecer en el listado actual con el siguiente correlativo y etiqueta ODOO. Abrirlo y comprobar los datos guardados. Probar iniciar, comentar y cerrar con los permisos habituales.
- Comprobar una incidencia SPEED: mantiene su detalle, filtros y atención anteriores.
- Repetir el PICK en un registro nuevo: permitido. Un reintento de la misma solicitud tras una respuesta perdida conserva el mismo correlativo para no duplicarla accidentalmente.

## Reglas y límites

- Se exige PICK finalizado y un único OUT relacionado también finalizado. La venta debe estar confirmada. Se consultan guías aceptadas y facturas de cliente publicadas del OUT; documentos faltantes no impiden registrar.
- Se conserva el código de cliente que referencia Speed y se muestra el RUC. No hay canal para Odoo. El contacto siempre empieza vacío y el usuario lo ingresa para cada incidencia; rigen las longitudes de las tablas actuales, incluido teléfono de 9 dígitos.
- OC: suma de ventas confirmadas del mismo cliente, número de OC, empresa y moneda. Si aparecen monedas distintas para esa OC, se rechaza para evitar mezclarlas. Fecha: confirmación de la venta vinculada al PICK, en hora de Lima. Si no hay número de OC, no se suman ventas con referencia vacía.
- La moneda actual de incidencias admite PEN y USD; otras monedas requieren ampliar ese esquema.
- Stock/compras son informativos. Se recorren movimientos de recepción finalizados. Si varias compras o recepciones compartidas no permiten determinar el reparto exacto, se muestran todas las referencias y la advertencia **cantidad no trazable**, sin inventar un reparto FIFO ni atribuir al PICK todo lo recibido.
- Las unidades de venta y movimiento se convierten antes de obtener el precio. Las líneas de venta distintas del mismo producto se conservan separadas.
- La columna histórica ABC solo admite 1 carácter y la unidad 3; la categoría y unidad completas de Odoo se conservan en la copia complementaria y se muestran desde allí, sin recortarlas. Los campos numéricos de vale no se utilizan para las OC de compra de Odoo.

## Verificación

`npm test` ejecuta validaciones de cantidades, importes, conservación de documentos, guardado transaccional y reintentos. `npx quasar build -m electron --skip-pkg` compila interfaz, proceso principal y preload sin crear un instalador.

Las pruebas unitarias no sustituyen la comprobación del guardado en el IBM i con journaling activo. No ejecutar un registro de negocio como prueba sin identificarlo y coordinarlo.

## Activación realizada el 24/09/2026

- Respaldo previo de los archivos físicos TINCIDH y TINCIDD (nombres SQL TINCIDENCIAH y TINCIDENCIAD) en el archivo de salvado `CLS/INCODOBAK`.
- Migración aplicada en CLS; tablas journalizadas en `CLS/INCODOJRN`, receptor inicial `CLS/INCODO0001`. No volver a ejecutar la migración.
- Guardado real de prueba, lectura de la copia y completado de documento verificados dentro de una transacción finalmente revertida. No se dejó una incidencia de prueba. Como en cualquier inserción revertida, DB2 puede consumir un valor del correlativo de identidad.
- Listado y detalle de Speed comprobados antes y después de la migración. Filtros combinados de origen, PICK, guía, factura y OC verificados en DB2.
- Caso mixto validado: `03/PICK/00130` → `03/OUT/00117`, 700 unidades: 60 de stock y 640 de `OC-00000073` / `03/IN/00360`.
- Descarga anónima HTTPS del PDF de OC de `03/PICK/00005` verificada (respuesta 200, application/pdf). No se cambió la visibilidad del archivo.

