-- Historical demo packages must not advertise production/plugin update releases.

-- Retain their rows as quarantined evidence; explicit static fixtures remain separate.

UPDATE plugin_versions SET status = 'quarantined'
WHERE plugin_id = 'ai.branespace.standard.spatial' AND artifact_sha256 = '1560ddba13b9c1700d5a5226f310ed0b3010e8ec5b7b36289f2321cfab108ab2'
  AND signature_status = 'prototype-unsigned';

UPDATE plugin_versions SET status = 'quarantined'
WHERE plugin_id = 'ai.branespace.core.agentic-engine' AND artifact_sha256 = '84ca3626dc7ec02d514c12dee1f642e59c7e0bd5524f7d36897b9601bde193bd'
  AND signature_status = 'prototype-unsigned';

UPDATE plugin_versions SET status = 'quarantined'
WHERE plugin_id = 'ai.branespace.standard.memory' AND artifact_sha256 = '1f46fd13636eccf06593fb0e00e1479dc4a0de44cc2afed46f2ae4d0def4306c'
  AND signature_status = 'prototype-unsigned';

UPDATE plugin_versions SET status = 'quarantined'
WHERE plugin_id = 'ai.branespace.provider.openai' AND artifact_sha256 = 'fe02ec09fabccd3f2cc2dbb80dd49a1046f73c43083c11d2407d545be74b2d92'
  AND signature_status = 'prototype-unsigned';

UPDATE plugin_versions SET status = 'quarantined'
WHERE plugin_id = 'ai.branespace.provider.ollama' AND artifact_sha256 = '78e404fade76a292bb6b79bfbf94a93b3605da6a19e274e1312a6527020ca47d'
  AND signature_status = 'prototype-unsigned';

UPDATE plugin_versions SET status = 'quarantined'
WHERE plugin_id = 'com.example.simple-crm' AND artifact_sha256 = '8f0f37e0905df85bf3c9b0fff138f465551c93a01adf7b36d629722c3a660831'
  AND signature_status = 'prototype-unsigned';

UPDATE plugin_versions SET status = 'quarantined'
WHERE plugin_id = 'io.community.github-context' AND artifact_sha256 = '771c27529a376af220ba4a7581af4b3837e8b42f29ffe57df7ff1916541529fc'
  AND signature_status = 'prototype-unsigned';

UPDATE plugin_versions SET status = 'quarantined'
WHERE plugin_id = 'org.home.robot-bridge' AND artifact_sha256 = '654d88412ed9feef66560e69028ddee65f6390e48c60e0b86ca89adf6d48684d'
  AND signature_status = 'prototype-unsigned';

UPDATE plugins SET status = 'quarantined'
WHERE EXISTS (SELECT 1 FROM plugin_versions v WHERE v.plugin_id = plugins.id
  AND v.version = plugins.current_version AND v.status = 'quarantined')
  AND NOT EXISTS (SELECT 1 FROM plugin_versions v WHERE v.plugin_id = plugins.id AND v.status = 'published');

UPDATE registry_metadata SET value = 'prototype-quarantined-2026-09-24'
WHERE key = 'catalog_revision' AND value = 'prototype-2026-08-05.1';
