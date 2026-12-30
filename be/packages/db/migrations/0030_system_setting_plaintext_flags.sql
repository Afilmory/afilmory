-- Until now the system setting store never encrypted anything: is_sensitive was metadata only,
-- so every row flagged sensitive still holds plain text. The store now encrypts sensitive values
-- and decrypts rows by this flag, so clear it to match what the rows really hold.
-- `node ./dist/main.js system-settings:encrypt` then seals them.
UPDATE "system_setting" SET "is_sensitive" = false WHERE "is_sensitive" = true;
