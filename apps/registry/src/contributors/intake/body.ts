import { requireFact, SubmissionError } from './policy';
export async function bodyBytes(request: Request | Response, maximum: number): Promise<Uint8Array> {
  const declared = request.headers.get('content-length');
  if (declared !== null)
    requireFact(/^\d+$/u.test(declared) && Number(declared) <= maximum, 'body_too_large', 413);
  requireFact(request.body, 'body_required', 400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new SubmissionError('upload_timeout', 408)), 15000);
  });
  try {
    while (true) {
      const next = await Promise.race([reader.read(), deadline]);
      if (next.done) break;
      size += next.value.byteLength;
      requireFact(size <= maximum, 'body_too_large', 413);
      chunks.push(next.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  } catch (error) {
    void reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}
export async function jsonBody(request: Request, maximum: number): Promise<unknown> {
  requireFact(
    request.headers.get('content-type')?.split(';')[0] === 'application/json',
    'json_required',
    415,
  );
  const raw = await bodyBytes(request, maximum);
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  } catch {
    throw new SubmissionError('invalid_json', 400);
  }
}
