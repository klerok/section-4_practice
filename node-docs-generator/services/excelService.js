const ExcelJS = require("exceljs");

const STATUS_LABELS = {
  new: "Новый",
  paid: "Оплачен",
  cancelled: "Отменён",
};

const THIN_BORDER = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

function styleHeaderRow(row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1F1F1F" },
  };
  row.alignment = { vertical: "middle" };
  row.eachCell((cell) => {
    cell.border = THIN_BORDER;
  });
}

function applyBorders(sheet, fromRow, toRow) {
  for (let r = fromRow; r <= toRow; r++) {
    const row = sheet.getRow(r);
    row.eachCell({ includeEmpty: true }, (cell) => {
      cell.border = THIN_BORDER;
    });
  }
}

function autoFitColumns(sheet, { min = 8, max = 50, padding = 2 } = {}) {
  sheet.columns.forEach((column) => {
    let longest = String(column.header || "").length;
    column.eachCell({ includeEmpty: false }, (cell) => {
      let value = cell.value;
      if (value && typeof value === "object") {
        if (value.richText) {
          value = value.richText.map((t) => t.text).join("");
        } else if (value.formula != null) {
          value = value.result != null ? value.result : value.formula;
        } else if (value.text != null) {
          value = value.text;
        } else if (value instanceof Date) {
          value = value.toLocaleDateString("ru-RU");
        }
      }
      const len = String(value ?? "").length;
      if (len > longest) longest = len;
    });
    column.width = Math.min(max, Math.max(min, longest + padding));
  });
}

function orderTotal(order) {
  return order.items.reduce(
    (sum, item) => sum + Number(item.qty) * Number(item.price),
    0
  );
}

/**
 * @param {Array} orders
 * @param {import('http').ServerResponse} res
 */
async function streamOrdersExcel(orders, res) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "RPM Docs Service";
  workbook.created = new Date();

  const summary = workbook.addWorksheet("Сводка по заказам", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  summary.columns = [
    { header: "Номер", key: "number", width: 16 },
    { header: "Дата", key: "date", width: 14 },
    { header: "Клиент", key: "customer", width: 30 },
    { header: "Статус", key: "status", width: 14 },
    { header: "Позиций", key: "itemsCount", width: 12 },
    { header: "Итоговая сумма", key: "total", width: 18 },
  ];
  styleHeaderRow(summary.getRow(1));

  orders.forEach((order) => {
    summary.addRow({
      number: order.number,
      date: order.date,
      customer: order.customer.name,
      status: STATUS_LABELS[order.status] || order.status,
      itemsCount: order.items.length,
      total: orderTotal(order),
    });
  });

  const summaryLastDataRow = orders.length + 1;
  const summaryTotalRowIndex = summaryLastDataRow + 1;
  const summaryTotalRow = summary.getRow(summaryTotalRowIndex);
  summaryTotalRow.getCell(1).value = "Итого";
  summaryTotalRow.getCell(1).font = { bold: true };
  summaryTotalRow.getCell(5).value = {
    formula: `COUNTA(A2:A${summaryLastDataRow})`,
  };
  summaryTotalRow.getCell(5).font = { bold: true };
  summaryTotalRow.getCell(6).value = {
    formula: `SUM(F2:F${summaryLastDataRow})`,
  };
  summaryTotalRow.getCell(6).font = { bold: true };

  summary.getColumn("total").numFmt = '#,##0.00 "₽"';
  summary.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: 6 },
  };
  applyBorders(summary, 1, summaryTotalRowIndex);
  autoFitColumns(summary);

  const details = workbook.addWorksheet("Детализация позиций", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  details.columns = [
    { header: "№ заказа", key: "number", width: 16 },
    { header: "Позиция", key: "title", width: 35 },
    { header: "Кол-во", key: "qty", width: 10 },
    { header: "Цена", key: "price", width: 14 },
    { header: "Сумма", key: "total", width: 16 },
  ];
  styleHeaderRow(details.getRow(1));

  let detailRowIndex = 2;
  orders.forEach((order) => {
    order.items.forEach((item) => {
      details.addRow({
        number: order.number,
        title: item.title,
        qty: Number(item.qty),
        price: Number(item.price),
        total: { formula: `C${detailRowIndex}*D${detailRowIndex}` },
      });
      detailRowIndex += 1;
    });
  });

  const detailsLastDataRow = detailRowIndex - 1;
  const detailsTotalRowIndex = detailRowIndex;
  const detailsTotalRow = details.getRow(detailsTotalRowIndex);
  detailsTotalRow.getCell(1).value = "Итого";
  detailsTotalRow.getCell(1).font = { bold: true };
  detailsTotalRow.getCell(5).value = {
    formula: detailsLastDataRow >= 2 ? `SUM(E2:E${detailsLastDataRow})` : "0",
  };
  detailsTotalRow.getCell(5).font = { bold: true };

  details.getColumn("price").numFmt = '#,##0.00 "₽"';
  details.getColumn("total").numFmt = '#,##0.00 "₽"';
  details.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: 5 },
  };
  applyBorders(details, 1, detailsTotalRowIndex);
  autoFitColumns(details);

  await workbook.xlsx.write(res);
  res.end();
}

module.exports = { streamOrdersExcel, autoFitColumns };
