import type { Cell, Sheet } from './report';
const escape = (x: Cell) =>
  String(x ?? '').replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!,
  );
function download(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
// SpreadsheetML cells are explicitly typed. SKU and reference values are never formulas.
export function workbook(sheets: Sheet[]) {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="head"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#2148BD" ss:Pattern="Solid"/></Style></Styles>',
  ];
  for (const [index, sheet] of sheets.entries()) {
    for (let start = 0; start < Math.max(1, sheet.rows.length); start += 65000) {
      const name = index + 1 + '-' + (start / 65000 + 1) + ' ' + sheet.title.slice(0, 22);
      xml.push(
        '<Worksheet ss:Name="' +
          escape(name) +
          '"><Table><Column ss:Width="140" ss:Span="' +
          (sheet.columns.length - 1) +
          '"/>',
      );
      for (const [i, row] of [sheet.columns, ...sheet.rows.slice(start, start + 65000)].entries()) {
        xml.push(
          '<Row>' +
            row
              .map(
                (v) =>
                  '<Cell' +
                  (i ? '' : ' ss:StyleID="head"') +
                  '><Data ss:Type="' +
                  (typeof v === 'number' ? 'Number' : 'String') +
                  '">' +
                  escape(v) +
                  '</Data></Cell>',
              )
              .join('') +
            '</Row>',
        );
      }
      xml.push('</Table></Worksheet>');
    }
  }
  return xml.join('') + '</Workbook>';
}
export function excel(sheets: Sheet[], range: string) {
  download(
    new Blob([workbook(sheets)], { type: 'application/vnd.ms-excel' }),
    'Phu-tung-' + range + '.xml',
  );
}
export function printReport(sheets: Sheet[]) {
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:1px;height:1px;bottom:0;right:0;border:none';
  frame.onload = () => {
    const win = frame.contentWindow;
    if (win) {
      win.onafterprint = () => frame.remove();
      win.focus();
      win.print();
    }
  };
  frame.srcdoc =
    '<!doctype html><html lang="vi"><title>Báo cáo phụ tùng</title><style>@page{size:A4 landscape;margin:12mm}body{font:10px Arial;color:#132249}table{border-collapse:collapse;width:100%}td,th{border:1px solid #bbc6d6;padding:5px;overflow-wrap:anywhere}tr{break-inside:avoid}th{text-align:left}h2{break-after:avoid}</style><h1>Mekong Auto 3S · Quản lý phụ tùng</h1>' +
    sheets
      .map(
        (sheet) =>
          '<h2>' +
          escape(sheet.title) +
          '</h2><table><thead><tr>' +
          sheet.columns.map((c) => '<th>' + escape(c) + '</th>').join('') +
          '</tr></thead><tbody>' +
          sheet.rows
            .map(
              (row) =>
                '<tr>' +
                row
                  .map(
                    (c) =>
                      '<td>' +
                      escape(
                        typeof c === 'number'
                          ? c.toLocaleString('vi-VN', { maximumFractionDigits: 2 })
                          : (c ?? '—'),
                      ) +
                      '</td>',
                  )
                  .join('') +
                '</tr>',
            )
            .join('') +
          '</tbody></table>',
      )
      .join('') +
    '</html>';
  document.body.append(frame);
}
