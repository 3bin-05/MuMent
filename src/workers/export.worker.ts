import ExcelJS from "exceljs";
import { sanitizeSpreadsheetCell } from "@shared/validation/sanitize";
import { toTransferableArrayBuffer } from "./exportBuffer";

export interface ExportWorkerRequest {
  sheetName: string;
  columns: Array<{ header: string; key: string; width?: number }>;
  rows: Array<Record<string, string | number | boolean | null | undefined>>;
}

self.onmessage = async (event: MessageEvent<ExportWorkerRequest>) => {
  try {
    const { sheetName, columns, rows } = event.data;
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "µMENT — µLearn SBC";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(sheetName.slice(0, 31) || "Export");
    sheet.columns = columns.map((c) => ({
      header: sanitizeSpreadsheetCell(c.header),
      key: c.key,
      width: c.width ?? 22,
    }));

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: "FF181322" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF3EEFC" },
    };

    for (const row of rows) {
      const sanitized: Record<string, string | number> = {};
      for (const col of columns) {
        const val = row[col.key];
        sanitized[col.key] =
          typeof val === "number" ? val : sanitizeSpreadsheetCell(val ?? "");
      }
      sheet.addRow(sanitized);
    }

    const rawBuffer = await workbook.xlsx.writeBuffer();
    const arrayBuffer = toTransferableArrayBuffer(rawBuffer);
    self.postMessage({ ok: true, buffer: arrayBuffer }, { transfer: [arrayBuffer] });
  } catch (err) {
    self.postMessage({
      ok: false,
      error: err instanceof Error ? err.message : "Failed to generate Excel workbook",
    });
  }
};
