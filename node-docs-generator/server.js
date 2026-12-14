const path = require("path");
const express = require("express");
const { orders } = require("./data/orders");
const { streamOrderPdf } = require("./services/pdfService");
const { streamOrdersExcel } = require("./services/excelService");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public")));

function filterOrders(status) {
  if (!status) return orders;
  return orders.filter((order) => order.status === status);
}

function findOrder(id) {
  const numericId = Number(id);
  return orders.find((order) => order.id === numericId);
}

function publicBaseUrl(req) {
  const host = req.get("host");
  return `${req.protocol}://${host}`;
}

app.get("/api/orders", (req, res) => {
  const { status } = req.query;
  const allowed = ["new", "paid", "cancelled"];
  if (status && !allowed.includes(status)) {
    return res.status(400).json({
      error: "Некорректный status. Допустимо: new, paid, cancelled",
    });
  }

  const list = filterOrders(status).map((order) => ({
    id: order.id,
    number: order.number,
    date: order.date,
    customer: order.customer,
    status: order.status,
    itemsCount: order.items.length,
    total: order.items.reduce((sum, item) => sum + item.qty * item.price, 0),
  }));

  res.json(list);
});

app.get("/api/orders/export/xlsx", async (req, res) => {
  try {
    const { status } = req.query;
    const allowed = ["new", "paid", "cancelled"];
    if (status && !allowed.includes(status)) {
      return res.status(400).json({
        error: "Некорректный status. Допустимо: new, paid, cancelled",
      });
    }

    const list = filterOrders(status);
    if (list.length === 0) {
      return res
        .status(404)
        .json({ error: "Заказы по заданному фильтру не найдены" });
    }

    const suffix = status ? `-${status}` : "";
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="orders${suffix}.xlsx"`
    );

    await streamOrdersExcel(list, res);
  } catch (err) {
    console.error("Excel export error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Ошибка генерации Excel" });
    }
  }
});

app.get("/api/orders/:id", (req, res) => {
  const order = findOrder(req.params.id);
  if (!order) {
    return res.status(404).json({ error: "Заказ не найден" });
  }
  res.json(order);
});

app.get("/api/orders/:id/pdf", async (req, res) => {
  try {
    const order = findOrder(req.params.id);
    if (!order) {
      return res.status(404).json({ error: "Заказ не найден" });
    }

    const download =
      req.query.download === "1" || req.query.download === "true";
    const filename = `order-${order.number}.pdf`;
    const disposition = download
      ? `attachment; filename="${filename}"`
      : `inline; filename="${filename}"`;

    const verifyUrl = `${publicBaseUrl(req)}/api/orders/${order.id}`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", disposition);

    await streamOrderPdf(order, verifyUrl, res);
  } catch (err) {
    console.error("PDF export error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "Ошибка генерации PDF" });
    }
  }
});

app.listen(PORT, () => {
  console.log(`Docs generator listening on http://localhost:${PORT}`);
});
