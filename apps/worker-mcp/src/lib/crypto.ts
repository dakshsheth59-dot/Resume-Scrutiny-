export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  // Copy into a plain ArrayBuffer so SubtleCrypto typings accept the buffer.
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.byteLength !== bb.byteLength) {
    // Still compare to reduce trivial timing leaks on length.
    let acc = ab.byteLength ^ bb.byteLength;
    const n = Math.min(ab.byteLength, bb.byteLength);
    for (let i = 0; i < n; i++) acc |= ab[i]! ^ bb[i]!;
    return acc === 0 && ab.byteLength === bb.byteLength;
  }
  let diff = 0;
  for (let i = 0; i < ab.byteLength; i++) diff |= ab[i]! ^ bb[i]!;
  return diff === 0;
}
