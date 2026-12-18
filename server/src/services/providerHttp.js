const MAX_BYTES = 128 * 1024;
const failure = () => new Error("Provider request failed");

export const providerRequest = async (fetchImpl, url, body) => {
  const response = await fetchImpl(url, {
    method: body ? "POST" : "GET",
    headers: body
      ? { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" }
      : { Accept: "application/json" },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok || Number(response.headers?.get?.("content-length")) > MAX_BYTES) {
    await response.body?.cancel?.();
    throw failure();
  }
  return response;
};

export const providerJson = async (response) => {
  if (!response.body?.getReader) return response.json();
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw failure();
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
};
