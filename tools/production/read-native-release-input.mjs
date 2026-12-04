import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { MAX_DOWNLOAD_MANIFEST_BYTES } from '../../apps/site/src/worker/downloads.ts';
import { createProductionClient, PRODUCTION_BUCKET, STAGING_BUCKET } from '../../apps/site/scripts/stage-application-object.mjs';

const [profile, expected, size, destination] = process.argv.slice(2);
const staging = size !== undefined && destination !== undefined;
if (!/^[a-f0-9]{64}$/.test(expected ?? '') ||
    (size === undefined) !== (destination === undefined) ||
    (staging && (!Number.isSafeInteger(Number(size)) || Number(size) < 1 || Number(size) >= 2 ** 31))) {
  throw new Error('Invalid release input.');
}
const client = createProductionClient(profile);
try {
  const bucket = staging ? STAGING_BUCKET : PRODUCTION_BUCKET;
  const response = await client.send(new GetObjectCommand({
    Bucket: bucket, Key: 'sha256/' + expected, ChecksumMode: 'ENABLED',
  }), { abortSignal: AbortSignal.timeout(staging ? 480000 : 30000) });
  const length = response.ContentLength;
  if (!Number.isSafeInteger(length) || length < 1 || (staging ? length !== Number(size) : length > MAX_DOWNLOAD_MANIFEST_BYTES)) {
    throw new Error('Release input length differs.');
  }
  let received = 0;
  const hash = createHash('sha256');
  const validate = new Transform({
    transform(chunk, _, callback) {
      received += chunk.length;
      if (received > length) return callback(new Error('Release input exceeded its bound.'));
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  const sink = staging ? createWriteStream(destination, { mode: 0o600, flags: 'wx' }) :
    new Writable({ write(_chunk, _encoding, done) { done(); } });
  await pipeline(response.Body, validate, sink);
  const actual = hash.digest();
  if (received !== length || actual.toString('hex') !== expected ||
      response.ChecksumSHA256 !== actual.toString('base64')) throw new Error('Release input checksum differs.');
  console.log(staging ? 'Verified the staged native release inputs.' : 'Verified the active production R2 map.');
} catch (error) {
  const status = error?.$metadata?.httpStatusCode;
  const known = ['AccessDenied', 'InvalidAccessKeyId', 'SignatureDoesNotMatch', 'ExpiredRequest',
    'RequestTimeTooSkewed', 'NotEntitled', 'NoSuchBucket', 'NoSuchKey', 'Unauthorized'];
  const reason = known.includes(error?.name) ? ' ' + error.name : '';
  throw new Error('R2 release input verification failed' + (Number.isInteger(status) ? ' (HTTP ' + status + reason + ')' : ''));
} finally {
  client.destroy();
}
