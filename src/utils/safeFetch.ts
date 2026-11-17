export interface SafeJsonResult<T = Record<string, any>> {
  ok: boolean;
  status: number;
  data: T | null;
  isHtml: boolean;
  rawText: string;
}

/**
 * Safely parses a Fetch Response as JSON without ever throwing
 * "Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON"
 * when an API route returns an HTML 404/502/SPA fallback page.
 */
export async function safeResponseJson<T = Record<string, any>>(
  res: Response
): Promise<SafeJsonResult<T>> {
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      isHtml: false,
      rawText: '',
    };
  }

  const trimmed = rawText.trim();
  const isHtml =
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<');

  if (!trimmed || isHtml) {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      isHtml,
      rawText,
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    return {
      ok: res.ok,
      status: res.status,
      data: parsed,
      isHtml: false,
      rawText,
    };
  } catch {
    return {
      ok: res.ok,
      status: res.status,
      data: null,
      isHtml: false,
      rawText,
    };
  }
}
