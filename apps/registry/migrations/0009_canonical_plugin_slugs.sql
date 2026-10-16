-- Repair only slugs produced by the previous publication implementation.
-- The existing UNIQUE constraint rejects collisions atomically; never reassign
-- a URL to a different plugin. Package coordinates and signed bytes are unchanged.
WITH RECURSIVE normalized(id, slug) AS (
  SELECT id, lower(replace(replace(id, '.', '-'), '_', '-'))
  FROM plugins WHERE slug = replace(id, '.', '-')
  UNION ALL
  SELECT id, replace(slug, '--', '-') FROM normalized WHERE instr(slug, '--') > 0
), final(id, slug) AS (
  SELECT id, trim(slug, '-') FROM normalized WHERE instr(slug, '--') = 0
)
UPDATE plugins SET slug = (SELECT slug FROM final WHERE final.id = plugins.id)
WHERE id IN (SELECT id FROM final)
  AND slug != (SELECT slug FROM final WHERE final.id = plugins.id);

CREATE TRIGGER plugins_canonical_slug_insert BEFORE INSERT ON plugins
WHEN length(NEW.slug) NOT BETWEEN 1 AND 128
  OR NEW.slug GLOB '*[^a-z0-9-]*'
  OR substr(NEW.slug, 1, 1) = '-' OR substr(NEW.slug, -1, 1) = '-'
  OR instr(NEW.slug, '--') > 0
BEGIN
  SELECT RAISE(ABORT, 'noncanonical_catalog_slug');
END;

CREATE TRIGGER plugins_canonical_slug_update BEFORE UPDATE OF slug ON plugins
WHEN length(NEW.slug) NOT BETWEEN 1 AND 128
  OR NEW.slug GLOB '*[^a-z0-9-]*'
  OR substr(NEW.slug, 1, 1) = '-' OR substr(NEW.slug, -1, 1) = '-'
  OR instr(NEW.slug, '--') > 0
BEGIN
  SELECT RAISE(ABORT, 'noncanonical_catalog_slug');
END;
