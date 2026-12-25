/**
 * Converts workbook writer output (e.g. ExcelJS browser `Uint8Array`, Node `Buffer`,
 * slice view, or raw `ArrayBuffer`) into a standalone transferable `ArrayBuffer`.
 */
export function toTransferableArrayBuffer(raw: unknown): ArrayBuffer {
  if (raw instanceof ArrayBuffer) {
    return raw;
  }

  if (ArrayBuffer.isView(raw)) {
    if (
      raw.buffer instanceof ArrayBuffer &&
      raw.byteOffset === 0 &&
      raw.byteLength === raw.buffer.byteLength
    ) {
      return raw.buffer;
    }

    const copy = new Uint8Array(raw.byteLength);
    copy.set(new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength));
    return copy.buffer;
  }

  if (raw && typeof raw === "object" && "length" in raw) {
    return Uint8Array.from(raw as ArrayLike<number>).buffer;
  }

  throw new Error("Unexpected Excel buffer format returned by workbook writer.");
}
