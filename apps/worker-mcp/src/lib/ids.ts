export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "")}`;
}

export function isUuidLike(value: string): boolean {
  return /^[0-9a-zA-Z_-]{8,128}$/.test(value);
}
