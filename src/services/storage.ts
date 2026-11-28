// 前端资产上传（Task 9 / A9）。uploadAsset 签名以 brief 为准：读取本地资产字节，
// 经 Function 白名单上传路由写入 Qoder Sites Storage，返回稳定公网（同源公共读）URL。
import { requestBackend, RequestError } from './api';

const REMOTE_KEY = /^models\/placeholder-[a-z0-9-]+\.glb$/;

export async function uploadAsset(localPath: string, remoteKey: string): Promise<string> {
  if (!REMOTE_KEY.test(remoteKey)) throw new RequestError('invalid_input', 0, false);
  let bytes: Uint8Array;
  try {
    const response = await fetch(localPath, { credentials: 'same-origin', signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new RequestError('asset_unavailable', response.status, false);
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError('network_error', 0, true);
  }
  if (bytes.length < 4 || bytes[0] !== 0x67 || bytes[1] !== 0x6c || bytes[2] !== 0x54 || bytes[3] !== 0x46) {
    throw new RequestError('invalid_upload', 0, false);
  }
  const body = await requestBackend(`/api/assets?key=${encodeURIComponent(remoteKey)}`, {
    method: 'POST', headers: { 'content-type': 'model/gltf-binary' }, body: bytes,
  });
  const url = (body as { url?: unknown })?.url;
  if (typeof url !== 'string' || !url.startsWith('/functions/v1/app/api/assets/')) throw new RequestError('invalid_response', 0, true);
  return url;
}