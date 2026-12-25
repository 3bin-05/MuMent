import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { toTransferableArrayBuffer } from "@/workers/exportBuffer";

describe("Excel export worker buffer conversion", () => {
  it("converts Uint8Array, sub-views, and ArrayBuffer into a transferable ArrayBuffer", () => {
    const plainBytes = new Uint8Array([10, 20, 30, 40]);
    const fromFullView = toTransferableArrayBuffer(plainBytes);
    expect(fromFullView).toBeInstanceOf(ArrayBuffer);
    expect(Array.from(new Uint8Array(fromFullView))).toEqual([10, 20, 30, 40]);

    // Sub-view with non-zero byteOffset copies only the sliced bytes
    const subView = plainBytes.subarray(1, 3);
    const fromSlice = toTransferableArrayBuffer(subView);
    expect(fromSlice).toBeInstanceOf(ArrayBuffer);
    expect(fromSlice.byteLength).toBe(2);
    expect(Array.from(new Uint8Array(fromSlice))).toEqual([20, 30]);

    const rawBuffer = new Uint8Array([1, 2, 3]).buffer;
    expect(toTransferableArrayBuffer(rawBuffer)).toBe(rawBuffer);
  });

  it("produces a valid transferable ArrayBuffer from ExcelJS writeBuffer output", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Participants");
    sheet.columns = [{ header: "Name", key: "name" }];
    sheet.addRow({ name: "Ebin Reji" });

    const written = await workbook.xlsx.writeBuffer();
    const transferable = toTransferableArrayBuffer(written);

    expect(transferable).toBeInstanceOf(ArrayBuffer);
    expect(transferable.byteLength).toBeGreaterThan(100);
    // XLSX is a ZIP archive starting with 'PK' (0x50, 0x4b)
    const header = new Uint8Array(transferable.slice(0, 2));
    expect(Array.from(header)).toEqual([0x50, 0x4b]);
  });
});
