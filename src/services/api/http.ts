import { devUserHeaders } from './dev-identity';

export async function apiRequest<T>(baseUrl: string, path: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers);
    Object.entries(devUserHeaders()).forEach(([k, v]) => headers.set(k, v));
    // A FormData body must keep the browser's own multipart Content-Type (it carries the boundary).
    const isForm = init?.body instanceof FormData;
    if (!isForm && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }

    const res = await fetch(`${baseUrl}${path}`, { ...init, headers });

    if (!res.ok) {
        const body = await res.json().catch(() => null);
        const detail = typeof body?.detail === "string" ? body.detail : `${res.status} : ${res.statusText}`;
        throw new Error(detail);
    }

    return (await res.json()) as T;
}