import { handleApiRequest, createCloudflareKvStorage } from '../../lib/core.mjs';

export async function onRequest(context) {
  const workerEnv = { ...context.env, RUNTIME: 'cloudflare-pages' };
  const url = new URL(context.request.url);
  const primary = 'https://onchainwrapped.pages.dev';
  if (url.origin === primary) {
    const headers = new Headers(context.request.headers);
    headers.set('X-Wrapped-Origin',primary);
    const target = 'https://discord-yappers-2026.pages.dev' + url.pathname + url.search;
    return fetch(new Request(target, {method:context.request.method, headers, body:context.request.body, redirect:'manual'}));
  }
  if (context.request.headers.get('X-Wrapped-Origin') === primary) {
    workerEnv.PUBLIC_URL = primary;
    workerEnv.DISCORD_REDIRECT_URI = primary + '/api/auth/discord/callback';
  }
  return handleApiRequest(context.request, workerEnv, createCloudflareKvStorage(workerEnv));
}
