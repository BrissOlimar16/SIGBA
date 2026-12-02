ALTER TABLE uni_alumnos ADD COLUMN IF NOT EXISTS rfid VARCHAR(10);
CREATE INDEX IF NOT EXISTS ix_uni_alumnos_rfid ON uni_alumnos (rfid);
