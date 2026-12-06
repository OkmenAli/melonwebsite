export class ImageCache {
  private entries = new Map<string, { bytes: Buffer; until: number }>();
  private bytes = 0;
  constructor(private maxBytes = 16 * 1024 * 1024, private ttl = 60000, private now = Date.now) {}
  async get(key: string, render: () => Promise<Buffer>) {
    const existing = this.entries.get(key);
    if (existing && existing.until > this.now()) return existing.bytes;
    if (existing) { this.bytes -= existing.bytes.length; this.entries.delete(key); }
    const bytes = await render();
    if (bytes.length > this.maxBytes) return bytes;
    // Concurrent renders may have populated the same key while this render awaited.
    const current = this.entries.get(key);
    if (current) { this.bytes -= current.bytes.length; this.entries.delete(key); }
    while (this.bytes + bytes.length > this.maxBytes && this.entries.size) {
      const oldest = this.entries.keys().next().value!;
      this.bytes -= this.entries.get(oldest)!.bytes.length;
      this.entries.delete(oldest);
    }
    this.entries.set(key, { bytes, until: this.now() + this.ttl });
    this.bytes += bytes.length;
    return bytes;
  }
}
export const imageCache = new ImageCache();
