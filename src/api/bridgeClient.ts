export interface LocalServiceHealth {
  ok: boolean;
  service?: string;
  mode?: string;
  message: string;
}

export async function checkLocalServiceHealth(baseUrl: string): Promise<LocalServiceHealth> {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  if (!cleaned) {
    return { ok: false, message: '请先填写本地服务地址' };
  }
  try {
    const resp = await fetch(`${cleaned}/api/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!resp.ok) {
      return { ok: false, message: `服务响应异常（状态码 ${resp.status}）` };
    }
    const data = (await resp.json()) as { status?: string; service?: string; mode?: string };
    if (data.status === 'ok') {
      return {
        ok: true,
        service: data.service,
        mode: data.mode,
        message: '本地分析服务连接正常',
      };
    }
    return { ok: false, message: '服务返回了未知状态' };
  } catch {
    return { ok: false, message: '无法连接到本地分析服务，当前已自动保持纯离线运行' };
  }
}
