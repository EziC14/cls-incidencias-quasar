-- Ampliación del módulo ATC Odoo para incidencias antes de la entrega.
-- Ejecutar una sola vez sobre la base DB2 de incidencias.
-- Los registros existentes se clasifican como POSTENTREGA.
ALTER TABLE CLS.TINCIDODOO ADD COLUMN STAGE VARCHAR(12) NOT NULL DEFAULT 'POSTENTREGA';
ALTER TABLE CLS.TINCIDODOO ADD CONSTRAINT CLS.TINODSTAGE
  CHECK (STAGE IN ('PREENTREGA','POSTENTREGA'));
