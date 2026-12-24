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
  if (url.origin === 'https://discord-yappers-2026.pages.dev') {
    Object.assign(workerEnv, {"MINT_ENABLED":"true","CONTRACT_ADDRESS":"0xCF13000EF83de214deb4bC8d0ae5f50A7979F1AB","INK_ROYALTY_BPS":"1000","INK_RENDERER":"0x7FF6502641C3a97e99826B5A106D73e6298c73CB"});
  }
  return handleApiRequest(context.request, workerEnv, createCloudflareKvStorage(workerEnv));
}
