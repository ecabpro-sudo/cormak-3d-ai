import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const API = 'https://api.cormak.app/v1';
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_PHOTO_BYTES = 2_250_000;
const quality = { type: 'string', enum: ['basic', 'medium', 'high'] };
const uuid = { type: 'string', pattern: UUID.source };
const tool = (name, description, properties = {}, required = [], readOnlyHint = true) => ({
  name, description,
  inputSchema: { type: 'object', properties, required, additionalProperties: false },
  annotations: { readOnlyHint, destructiveHint: false, idempotentHint: true, openWorldHint: true },
});

export const tools = [
  tool('list_3d_models', 'List live 3D model tiers from Cormak. Free.'),
  tool('quote_3d', 'Get the maximum AI-credit cost for a quality tier. Free.', { quality }),
  tool('get_3d_credits', 'Read available Cormak AI credits and AI consent status.'),
  tool('generate_3d', 'Start a paid, asynchronous 3D job after user approval. Pass the agreed maximum and keep the same UUID and inputs after an ambiguous failure.', {
    request_id: uuid,
    expected_max_credits: { type: 'integer', minimum: 1 },
    confirm_spend: { type: 'boolean', const: true },
    quality,
    prompt: { type: 'string', maxLength: 600, description: 'Object description, or optional texture guidance with photos.' },
    photo_paths: { type: 'array', minItems: 1, maxItems: 4, items: { type: 'string' }, description: 'User-selected PNG, JPEG or WebP paths relative to the configured photo directory.' },
  }, ['request_id', 'expected_max_credits', 'confirm_spend'], false),
  tool('get_3d_status', 'Check progress by job ID. Completed jobs include a fresh, private GLB download link.', { job_id: uuid }, ['job_id']),
  tool('list_3d_jobs', 'Recover a job ID using request_id, or show recent 3D jobs. Searches the latest 100 API jobs.', { request_id: uuid }),
];

class ToolError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

const invalid = message => new ToolError('invalid_input', message);

async function readPhoto(directory, file) {
  if (typeof file !== 'string' || !file || isAbsolute(file)) {
    throw invalid('Use relative paths inside the configured photo directory.');
  }
  const within = path => {
    const name = relative(directory, path);
    return name && !isAbsolute(name) && name !== '..' && !name.startsWith('..' + sep);
  };
  const candidate = resolve(directory, file);
  if (!within(candidate)) throw invalid('The photo must be inside the configured photo directory.');
  try {
    const path = await realpath(candidate);
    if (!within(path)) throw invalid('The photo resolves outside the configured photo directory.');
    const handle = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | (constants.O_NOFOLLOW ?? 0));
    try {
      const info = await handle.stat();
      if (!info.isFile() || info.size > MAX_PHOTO_BYTES) throw invalid('Each photo must be a regular file of at most 2.25 MB.');
      const buffer = Buffer.alloc(info.size + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      if (bytesRead !== info.size) throw invalid('The photo changed while it was being read.');
      const bytes = buffer.subarray(0, bytesRead);
      let mime;
      if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) mime = 'image/png';
      else if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) mime = 'image/jpeg';
      else if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') mime = 'image/webp';
      if (!mime) throw invalid('Choose a PNG, JPEG or WebP photo.');
      return { mime_type: mime, data: bytes.toString('base64') };
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error instanceof ToolError) throw error;
    throw invalid('Could not read the selected photo.');
  }
}

export function createService({ request = fetch, env = process.env } = {}) {
  const requestApi = async (path, { auth = false, body, requestId } = {}) => {
    const headers = { Accept: 'application/json' };
    if (auth) {
      const key = env.CORMAK_API_KEY?.trim();
      if (!/^ck_live_[0-9a-f]{64}$/i.test(key ?? '')) {
        throw new ToolError('missing_api_key', 'Set CORMAK_API_KEY using a key from https://app.cormak.app/api.');
      }
      headers.Authorization = 'Bearer ' + key;
    }
    if (body) headers['Content-Type'] = 'application/json';
    if (requestId) headers['Idempotency-Key'] = requestId;
    let response;
    let data;
    try {
      response = await request(API + path, {
        headers, method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
        signal: AbortSignal.timeout(30_000), redirect: 'error',
      });
      data = await response.json();
    } catch {
      throw new ToolError('service_unavailable', 'Cormak did not return a JSON response.', requestId ? { request_id: requestId } : {});
    }
    if (!response.ok) {
      const code = data?.error?.code;
      const publicCode = typeof code === 'string' && /^[a-z_]{1,60}$/.test(code) ? code : 'service_unavailable';
      const hints = {
        plan_required: 'The Cormak REST API requires Pro, Business or Elite.',
        invalid_api_key: 'Check or replace the API key at https://app.cormak.app/api.',
        insufficient_credits: 'Check your Cormak AI-credit balance before trying again.',
        ai_consent_required: 'Review the AI terms at https://app.cormak.app/settings.',
        quote_changed: 'Request a fresh quote and have the user approve the new maximum.',
        idempotency_conflict: 'Recover the original job with list_3d_jobs and the same request ID.',
        not_found: 'Check the job ID and Cormak account.',
      };
      const retryAfter = Number(response.headers.get('Retry-After'));
      throw new ToolError(publicCode, hints[publicCode] ?? 'Cormak could not complete the request (' + response.status + ').', {
        ...(requestId && { request_id: requestId }),
        ...(retryAfter > 0 && { retry_after_seconds: retryAfter }),
      });
    }
    return data;
  };

  return async (name, args = {}) => {
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw invalid('Pass an object as tool arguments.');
    const tier = args.quality ?? 'basic';
    if (!quality.enum.includes(tier)) throw invalid('Select basic, medium or high.');
    switch (name) {
      case 'list_3d_models':
        return { models: (await requestApi('/models')).models_3d };
      case 'quote_3d':
        return requestApi('/quote', { body: { kind: '3d', quality: tier } });
      case 'get_3d_credits': {
        const account = await requestApi('/account', { auth: true });
        return { ai_credits: account.ai_credits, ai_consent_required: account.ai_consent_required, plan: account.plan };
      }
      case 'generate_3d': {
        if (typeof args.request_id !== 'string' || !UUID.test(args.request_id) ||
            args.confirm_spend !== true || !Number.isSafeInteger(args.expected_max_credits) || args.expected_max_credits < 1) {
          throw invalid('Provide a request UUID, user-approved AI-credit maximum and confirm_spend: true.');
        }
        const { photo_paths: paths, prompt } = args;
        if (paths !== undefined && (!Array.isArray(paths) || paths.length < 1 || paths.length > 4)) {
          throw invalid('Choose one to four photos.');
        }
        if (prompt !== undefined && typeof prompt !== 'string') throw invalid('Provide a text description.');
        const description = prompt?.trim() ?? '';
        if ((!paths || description) && (description.length < (paths ? 3 : 10) || description.length > 600)) {
          throw invalid(paths ? 'Texture guidance must contain 3 to 600 characters.' : 'Describe the object in 10 to 600 characters.');
        }
        let images;
        if (paths) {
          const input = env.CORMAK_3D_INPUT_DIR;
          if (!input || !isAbsolute(input)) throw invalid('Set CORMAK_3D_INPUT_DIR to the absolute path of a dedicated photo folder.');
          const directory = await realpath(input).catch(() => { throw invalid('The configured photo directory is unavailable.'); });
          images = await Promise.all(paths.map(path => readPhoto(directory, path)));
          if (images.reduce((total, image) => total + image.data.length, 0) > 10_000_000) {
            throw invalid('The combined encoded photos exceed 10 MB. Resize the photos and try again.');
          }
        }
        return requestApi('/3d', { auth: true, requestId: args.request_id, body: {
          request_id: args.request_id, expected_max_credits: args.expected_max_credits, quality: tier,
          input_mode: paths ? 'photo' : 'prompt', ...(description && { prompt: description }), ...(images && { images }),
        } });
      }
      case 'get_3d_status': {
        if (typeof args.job_id !== 'string' || !UUID.test(args.job_id)) throw invalid('Provide the Cormak job UUID.');
        const job = await requestApi('/jobs/' + args.job_id, { auth: true });
        if (job.kind !== '3d') throw new ToolError('not_found', 'This job is outside the 3D workflow.');
        return job;
      }
      case 'list_3d_jobs': {
        if (args.request_id !== undefined && (typeof args.request_id !== 'string' || !UUID.test(args.request_id))) {
          throw invalid('Provide the original request UUID.');
        }
        const jobs = (await requestApi('/jobs?limit=100', { auth: true })).data;
        return { jobs: jobs.filter(job => job.kind === '3d' && (!args.request_id || job.request_id === args.request_id)) };
      }
      default:
        throw invalid('Unknown Cormak 3D tool.');
    }
  };
}

export async function serve({ input = process.stdin, output = process.stdout, call = createService() } = {}) {
  const send = response => output.write(JSON.stringify({ jsonrpc: '2.0', ...response }) + '\n');
  const versions = ['2025-11-25', '2025-06-18', '2025-03-26'];
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      send({ id: null, error: { code: -32700, message: 'Invalid JSON' } });
      continue;
    }
    if (!message || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
      send({ id: null, error: { code: -32600, message: 'Invalid request' } });
      continue;
    }
    if (message.id === undefined) continue;
    const { id, method, params } = message;
    if (method === 'initialize') {
      send({ id, result: {
        protocolVersion: versions.includes(params?.protocolVersion) ? params.protocolVersion : versions[0],
        serverInfo: { name: 'cormak-3d-ai', version: '1.0.1' }, capabilities: { tools: {} },
      } });
    } else if (method === 'ping' || method === 'tools/list') {
      send({ id, result: method === 'ping' ? {} : { tools } });
    } else if (method === 'tools/call') {
      try {
        const data = await call(params?.name, params?.arguments);
        send({ id, result: { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data } });
      } catch (error) {
        const data = error instanceof ToolError
          ? { error: error.code, message: error.message, ...error.details }
          : { error: 'service_unavailable', message: 'Cormak 3D could not complete the request.' };
        if (params?.name === 'generate_3d' && typeof params.arguments?.request_id === 'string' && UUID.test(params.arguments.request_id)) {
          data.request_id ??= params.arguments.request_id;
        }
        send({ id, result: { isError: true, content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data } });
      }
    } else {
      send({ id, error: { code: -32601, message: 'Method not found' } });
    }
  }
}

const entryFile = process.argv[1] && await realpath(process.argv[1]).catch(() => null);
if (entryFile === fileURLToPath(import.meta.url)) await serve();
