const BASE = 'http://localhost:5000/api';

export async function api(path, { method = 'GET', body } = {}) {
  const token = sessionStorage.getItem('token');
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  }).catch(() => { throw new Error('Cannot reach backend. Is it running?'); });
  const isJson = res.headers.get('content-type')?.includes('json');
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    if (res.status === 401 && token && !path.startsWith('/auth/')) {
      sessionStorage.clear();
      window.location.reload();
    }
    throw new Error(data.error || 'Request failed');
  }
  return data;
}
