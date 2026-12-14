const longTitles = [
  "Профессиональный ноутбук для разработки и аналитики данных с экраном 16 дюймов и SSD 1 ТБ", // 89
  "Многофункциональный лазерный МФУ A3 с двусторонней печатью и автоподачей документов", // 82
  "Беспроводная эргономичная клавиатура с русской раскладкой и подсветкой клавиш", // 76
  "Набор кабелей USB-C / HDMI / DisplayPort 2 м в усиленной оплётке для офисного стенда", // 83
  "Система видеонаблюдения из четырёх камер 4K с ночным режимом и облачным архивом", // 79
  "Комплект офисной мебели: регулируемый стол, кресло и тумба на колёсах для кабинета", // 81
];

function makeItems(count, seed = 1) {
  const base = [
    { title: "Ноутбук Lenovo ThinkPad X1", qty: 1, price: 145000 },
    { title: 'Монитор 27" IPS 144Hz', qty: 2, price: 28990 },
    { title: "Клавиатура механическая", qty: 1, price: 7490 },
    { title: "Мышь беспроводная Logitech", qty: 2, price: 3290 },
    { title: "Док-станция USB-C 8-in-1", qty: 1, price: 11990 },
    { title: "Наушники с шумоподавлением", qty: 1, price: 15990 },
    { title: "Внешний SSD 1TB NVMe", qty: 2, price: 9990 },
    { title: "Веб-камера Full HD", qty: 1, price: 5490 },
    { title: 'Рюкзак для ноутбука 15.6"', qty: 1, price: 4590 },
    { title: "Кабель HDMI 2.1 2м", qty: 3, price: 1290 },
    { title: "Зарядное устройство 65W GaN", qty: 2, price: 3990 },
    { title: "Подставка для ноутбука алюминиевая", qty: 1, price: 2790 },
    { title: "USB-хаб 4 порта 3.2", qty: 2, price: 1890 },
    { title: "Коврик для мыши XL", qty: 1, price: 990 },
    { title: "Сетевой фильтр 6 розеток", qty: 1, price: 2190 },
    { title: "Лампа настольная LED", qty: 1, price: 3490 },
    { title: "Органайзер для кабелей", qty: 3, price: 490 },
    { title: 'Чехол для планшета 11"', qty: 1, price: 2590 },
    { title: "Планшет для презентаций", qty: 1, price: 42990 },
    { title: "Стилус активный", qty: 1, price: 5990 },
    { title: "Карта памяти microSD 256GB", qty: 2, price: 2790 },
    { title: "Адаптер Ethernet USB-C", qty: 1, price: 2490 },
    { title: "Колонка Bluetooth портативная", qty: 1, price: 6990 },
    { title: "Держатель монитора газлифт", qty: 1, price: 8990 },
    { title: "Комплект винтов и крепежа VESA", qty: 1, price: 790 },
    { title: "Чистящий набор для экранов", qty: 2, price: 690 },
    { title: 'Антибликовая плёнка 16"', qty: 1, price: 1490 },
    { title: "Блок питания запасной 90W", qty: 1, price: 4590 },
  ];

  const items = [];
  for (let i = 0; i < count; i++) {
    const src = base[i % base.length];
    const useLong = i % 4 === 0;
    const title = useLong
      ? longTitles[i % longTitles.length]
      : `${src.title} (партия ${seed}-${i + 1})`;
    items.push({
      title,
      qty: src.qty + (i % 3),
      price: src.price + i * 10,
    });
  }
  return items;
}

const orders = [
  {
    id: 1,
    number: "INV-2026-001",
    date: "2026-03-12",
    customer: {
      name: "Иванов Алексей Петрович",
      email: "ivanov.a@example.com",
    },
    status: "paid",
    items: makeItems(28, 1),
  },
  {
    id: 2,
    number: "INV-2026-002",
    date: "2026-03-15",
    customer: {
      name: "Смирнова Елена Викторовна",
      email: "smirnova.e@example.com",
    },
    status: "new",
    items: [
      {
        title: "Подписка на облачное хранилище 1 ТБ (годовой тариф)",
        qty: 1,
        price: 4990,
      },
      {
        title: "Лицензия офисного пакета на 5 рабочих мест",
        qty: 1,
        price: 18990,
      },
      {
        title: "Консультация по внедрению документооборота (4 часа)",
        qty: 1,
        price: 12000,
      },
      {
        title: "Настройка резервного копирования и политики хранения",
        qty: 1,
        price: 8500,
      },
    ],
  },
  {
    id: 3,
    number: "INV-2026-003",
    date: "2026-03-18",
    customer: {
      name: "Козлов Дмитрий Сергеевич",
      email: "kozlov.d@example.com",
    },
    status: "cancelled",
    items: [
      {
        title:
          "Серверная стойка 42U с комплектом направляющих и кабельных органайзеров",
        qty: 1,
        price: 95000,
      },
      {
        title: "ИБП online 3000VA с батареями увеличенной ёмкости",
        qty: 2,
        price: 67800,
      },
      { title: "Коммутатор 24 порта Gigabit PoE+", qty: 1, price: 42500 },
    ],
  },
  {
    id: 4,
    number: "INV-2026-004",
    date: "2026-03-20",
    customer: {
      name: "Морозова Анна Игоревна",
      email: "morozova.a@example.com",
    },
    status: "paid",
    items: [
      {
        title: "Курс повышения квалификации по информационной безопасности",
        qty: 3,
        price: 25000,
      },
      {
        title: "Сертификация специалистов (экзамен + материалы)",
        qty: 3,
        price: 15000,
      },
      {
        title: "Печатные методические пособия (комплект)",
        qty: 3,
        price: 3200,
      },
    ],
  },
];

module.exports = { orders };
