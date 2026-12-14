const path = require("path");
const PDFDocument = require("pdfkit");
const QRCode = require("qrcode");

const regularFontPath = path.join(__dirname, "..", "fonts", "regular.ttf");
const boldFontPath = path.join(__dirname, "..", "fonts", "bold.ttf");

const STATUS_LABELS = {
  new: "Новый",
  paid: "Оплачен",
  cancelled: "Отменён",
};

const COLS = {
  num: { x: 40, width: 30 },
  title: { x: 70, width: 250 },
  qty: { x: 320, width: 50 },
  price: { x: 370, width: 80 },
  sum: { x: 450, width: 105 },
};

function formatMoney(value) {
  return Number(value).toLocaleString("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDate(isoDate) {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("ru-RU");
}

function rublesInWords(amount) {
  const units = [
    "",
    "один",
    "два",
    "три",
    "четыре",
    "пять",
    "шесть",
    "семь",
    "восемь",
    "девять",
  ];
  const unitsFem = [
    "",
    "одна",
    "две",
    "три",
    "четыре",
    "пять",
    "шесть",
    "семь",
    "восемь",
    "девять",
  ];
  const teens = [
    "десять",
    "одиннадцать",
    "двенадцать",
    "тринадцать",
    "четырнадцать",
    "пятнадцать",
    "шестнадцать",
    "семнадцать",
    "восемнадцать",
    "девятнадцать",
  ];
  const tens = [
    "",
    "",
    "двадцать",
    "тридцать",
    "сорок",
    "пятьдесят",
    "шестьдесят",
    "семьдесят",
    "восемьдесят",
    "девяносто",
  ];
  const hundreds = [
    "",
    "сто",
    "двести",
    "триста",
    "четыреста",
    "пятьсот",
    "шестьсот",
    "семьсот",
    "восемьсот",
    "девятьсот",
  ];

  const plural = (n, one, few, many) => {
    const n10 = n % 10;
    const n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  };

  const triadToWords = (n, feminine) => {
    const h = Math.floor(n / 100);
    const t = Math.floor((n % 100) / 10);
    const u = n % 10;
    const parts = [];
    if (h) parts.push(hundreds[h]);
    if (t === 1) {
      parts.push(teens[u]);
    } else {
      if (t) parts.push(tens[t]);
      if (u) parts.push((feminine ? unitsFem : units)[u]);
    }
    return parts.join(" ");
  };

  const total = Math.round(Number(amount) * 100);
  const rub = Math.floor(total / 100);
  const kop = total % 100;

  if (rub === 0) {
    return `Ноль рублей ${String(kop).padStart(2, "0")} копеек`;
  }

  const billions = Math.floor(rub / 1_000_000_000);
  const millions = Math.floor((rub % 1_000_000_000) / 1_000_000);
  const thousands = Math.floor((rub % 1_000_000) / 1000);
  const rest = rub % 1000;

  const chunks = [];
  if (billions) {
    chunks.push(
      `${triadToWords(billions, false)} ${plural(
        billions,
        "миллиард",
        "миллиарда",
        "миллиардов"
      )}`
    );
  }
  if (millions) {
    chunks.push(
      `${triadToWords(millions, false)} ${plural(
        millions,
        "миллион",
        "миллиона",
        "миллионов"
      )}`
    );
  }
  if (thousands) {
    chunks.push(
      `${triadToWords(thousands, true)} ${plural(
        thousands,
        "тысяча",
        "тысячи",
        "тысяч"
      )}`
    );
  }
  if (rest) {
    chunks.push(triadToWords(rest, false));
  }

  const rubWord = plural(rub, "рубль", "рубля", "рублей");
  const kopWord = plural(kop, "копейка", "копейки", "копеек");
  const text = `${chunks.join(" ")} ${rubWord} ${String(kop).padStart(
    2,
    "0"
  )} ${kopWord}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function drawTableHeader(doc, y) {
  const rowH = 22;
  doc.save();
  doc
    .rect(COLS.num.x, y, COLS.sum.x + COLS.sum.width - COLS.num.x, rowH)
    .fill("#1f2937");
  doc.fillColor("#ffffff").font("Bold").fontSize(9);
  doc.text("№", COLS.num.x + 4, y + 6, {
    width: COLS.num.width - 6,
    lineBreak: false,
  });
  doc.text("Наименование", COLS.title.x + 4, y + 6, {
    width: COLS.title.width - 8,
    lineBreak: false,
  });
  doc.text("Кол-во", COLS.qty.x, y + 6, {
    width: COLS.qty.width - 4,
    align: "right",
    lineBreak: false,
  });
  doc.text("Цена", COLS.price.x, y + 6, {
    width: COLS.price.width - 4,
    align: "right",
    lineBreak: false,
  });
  doc.text("Сумма", COLS.sum.x, y + 6, {
    width: COLS.sum.width - 4,
    align: "right",
    lineBreak: false,
  });
  doc.restore();
  return y + rowH;
}

function drawDocHeader(doc, order, qrBuffer) {
  const leftX = doc.page.margins.left;
  let y = doc.page.margins.top;

  doc
    .font("Bold")
    .fontSize(16)
    .fillColor("#111827")
    .text(`Счёт / накладная ${order.number}`, leftX, y, { width: 360 });
  y = doc.y + 6;

  doc.font("Regular").fontSize(10).fillColor("#374151");
  doc.text(`Дата: ${formatDate(order.date)}`, leftX, y);
  y = doc.y + 2;
  doc.text(`Клиент: ${order.customer.name}`, leftX, y);
  y = doc.y + 2;
  doc.text(`Email: ${order.customer.email}`, leftX, y);
  y = doc.y + 2;
  doc.text(`Статус: ${STATUS_LABELS[order.status] || order.status}`, leftX, y);

  const qrSize = 90;
  const qrX = doc.page.width - doc.page.margins.right - qrSize;
  const qrY = doc.page.margins.top;
  doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });
  doc
    .font("Regular")
    .fontSize(8)
    .fillColor("#6b7280")
    .text("Проверить заказ", qrX, qrY + qrSize + 2, {
      width: qrSize,
      align: "center",
      lineBreak: false,
    });

  return Math.max(doc.y, qrY + qrSize + 20) + 10;
}

/**
 * @param {object} order
 * @param {string} verifyUrl
 * @param {import('http').ServerResponse} res
 */
async function streamOrderPdf(order, verifyUrl, res) {
  const qrBuffer = await QRCode.toBuffer(verifyUrl, { width: 140, margin: 1 });

  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 40, bottom: 50, left: 40, right: 40 },
    bufferPages: true,
  });
  doc.pipe(res);

  doc.registerFont("Regular", regularFontPath);
  doc.registerFont("Bold", boldFontPath);

  let y = drawDocHeader(doc, order, qrBuffer);
  y = drawTableHeader(doc, y);

  const bottomLimit = () => doc.page.height - doc.page.margins.bottom;

  order.items.forEach((item, index) => {
    doc.font("Regular").fontSize(9).fillColor("#111827");
    const titleHeight = doc.heightOfString(item.title, {
      width: COLS.title.width - 8,
    });
    const rowHeight = Math.max(titleHeight + 10, 22);
    const lineSum = item.qty * item.price;

    if (y + rowHeight > bottomLimit()) {
      doc.addPage();
      y = doc.page.margins.top;
      y = drawTableHeader(doc, y);
    }

    if (index % 2 === 0) {
      doc.save();
      doc
        .rect(
          COLS.num.x,
          y,
          COLS.sum.x + COLS.sum.width - COLS.num.x,
          rowHeight
        )
        .fill("#f3f4f6");
      doc.restore();
    }

    const textY = y + 5;
    const textOpts = { lineBreak: false };
    doc.fillColor("#111827").font("Regular").fontSize(9);
    doc.text(String(index + 1), COLS.num.x + 4, textY, {
      width: COLS.num.width - 6,
      ...textOpts,
    });
    doc.text(item.title, COLS.title.x + 4, textY, {
      width: COLS.title.width - 8,
      height: rowHeight - 6,
    });
    doc.text(String(item.qty), COLS.qty.x, textY, {
      width: COLS.qty.width - 4,
      align: "right",
      ...textOpts,
    });
    doc.text(formatMoney(item.price), COLS.price.x, textY, {
      width: COLS.price.width - 4,
      align: "right",
      ...textOpts,
    });
    doc.text(formatMoney(lineSum), COLS.sum.x, textY, {
      width: COLS.sum.width - 4,
      align: "right",
      ...textOpts,
    });

    doc
      .moveTo(COLS.num.x, y + rowHeight)
      .lineTo(COLS.sum.x + COLS.sum.width, y + rowHeight)
      .strokeColor("#d1d5db")
      .lineWidth(0.5)
      .stroke();

    y += rowHeight;
  });

  const grandTotal = order.items.reduce(
    (acc, item) => acc + item.qty * item.price,
    0
  );
  const totalBlockHeight = 70;

  if (y + totalBlockHeight > bottomLimit()) {
    doc.addPage();
    y = doc.page.margins.top;
  }

  y += 16;
  doc
    .font("Bold")
    .fontSize(13)
    .fillColor("#111827")
    .text(`Итого: ${formatMoney(grandTotal)} ₽`, COLS.num.x, y, {
      width: COLS.sum.x + COLS.sum.width - COLS.num.x,
      align: "right",
      lineBreak: false,
    });
  y += 22;
  doc
    .font("Regular")
    .fontSize(10)
    .fillColor("#374151")
    .text(`Сумма прописью: ${rublesInWords(grandTotal)}`, COLS.num.x, y, {
      width: COLS.sum.x + COLS.sum.width - COLS.num.x,
      height: 40,
    });

  const { start, count } = doc.bufferedPageRange();
  for (let i = start; i < start + count; i++) {
    doc.switchToPage(i);
    const savedBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc
      .font("Regular")
      .fontSize(9)
      .fillColor("#666666")
      .text(`Страница ${i + 1} из ${count}`, 40, doc.page.height - 30, {
        align: "center",
        width: doc.page.width - 80,
        lineBreak: false,
      });
    doc.page.margins.bottom = savedBottom;
  }

  doc.end();
}

module.exports = { streamOrderPdf };
