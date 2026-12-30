# Stock Ledger — Inventory & Sales Management Demo

A functional, browser-based portfolio demonstration of inventory administration: product availability, point-of-sale entry, physical counts, goods receipts, and transaction reporting.

**All products, amounts, stock balances and transaction records are fictional.** This standalone demo is original work and does not contain proprietary software, production configuration or client information. It is inspired by the workflow of inventory management systems commonly implemented with Excel forms and VBA macros; this implementation uses HTML, CSS and JavaScript, not VBA.

## Try it

Open `index.html` in a modern browser. No dependencies, backend, sign-in, account creation or external service is needed. For consistent browser storage behavior, you can optionally serve it locally:

```sh
python -m http.server 8000
```

Then visit [http://localhost:8000](http://localhost:8000). The application is also structured for static hosting (for example, GitHub Pages).

## Capabilities

| Module | What it demonstrates |
| --- | --- |
| Overview | On-hand quantities, inventory value at cost, recorded sales revenue and reorder alerts |
| Product register | SKU/category search, availability filtering, sorting and stock export |
| Point of sale | A multi-item sale form, quantities, integer-cent pricing, insufficient-stock validation and atomic posting |
| Physical count | Replacing expected stock with an actual shelf count, with quantity differences and an audit reference |
| Goods receipts | Incoming stock registration against a purchase order or goods receipt reference |
| Reporting | Sales line-item CSV, product inventory CSV and stock-movement CSV for spreadsheet analysis |

## Example workflow

1. On **Overview**, locate the document trays with 3 units on hand, below their reorder threshold.
2. Open **Record sale**, add 2 document trays and 1 notebook, review the USD total, and confirm the sale. The remaining stock and sales register update automatically.
3. Open **Stock movements → Receive stock**, choose the document trays, enter 12 units with reference `PO-105`, and post the receipt.
4. Switch to **Physical count**, enter the physically counted quantity and an explanatory reference, and review the stock impact before posting.
5. Open **History & exports** to inspect the before/change/after ledger entries and download the inventory, sales and movement reports as CSV.

Use **Reset sample data** to return to the original fictional records (after confirming).

## Implementation

- `index.html`: accessible application shell and navigation.
- `styles.css`: responsive application styling; no external fonts or image dependencies.
- `app.js`: view rendering, form handling, local persistence, and CSV downloads.
- `ledger.js`: dependency-free data model, validations, transactions, KPIs and reporting functions. Shared between the browser and tests.
- `ledger.test.js`: automated unit/integration-style tests for business rules using Node.js built-in test runner.

Stock balances cannot be negative. Quantities are nonnegative whole units; sale and receipt quantities must be positive. All sale lines are validated before changing any stock balance. Duplicate sale items are aggregated. Unit prices and totals are kept in integer cents, avoiding floating-point rounding in the transaction logic. Count and receipt records retain the before/after values, change, timestamp, transaction type and reference. CSV cells escape quotes and delimiters; potentially spreadsheet-interpreted strings are prefixed before export.

## Test

Use Node.js 18 or later:

```sh
node --test ledger.test.js
```

The tests cover fixture integrity, exact totals, multi-product and duplicate-item sales, atomic rejection of overselling, invalid inputs, counts to zero, receipts, persisted-state validation, and CSV escaping.

## Data & design limitations

- This is a single-browser demo, not a production inventory platform. The state is held in local storage and does not synchronize across devices, users or browsers.
- Local storage may be unavailable for some browser settings or file URLs. The application remains functional for that session and displays a notice.
- No user authentication, authorization, database, accounting integrations, taxes, discounts, returns, supplier management, or server-side audit integrity is implemented.
- Sales revenue is the sum of sample and newly posted transactions, not real business revenue.
- Exported CSVs can be opened in Excel, LibreOffice or equivalent software. They are not macro-enabled Excel workbooks.
- The project demonstrates general business logic and UX, not the original software or confidential work of any customer.

---

## Español

**Stock Ledger** es una demostración funcional de un sistema de inventarios y ventas, con datos cien por ciento ficticios. Representa un flujo típico de trabajo de control administrativo inspirado en sistemas de Excel/VBA, desarrollado aquí en HTML, CSS y JavaScript.

### Cómo usarla

Abre `index.html` en un navegador moderno o inicia un servidor local mediante `python -m http.server 8000`. No requiere registro ni conexión a servicios externos.

- Consulta existencias, cantidades mínimas y alertas de reposición.
- Registra ventas de uno o varios productos con validación de stock.
- Captura recuentos físicos e ingresos de mercancía con referencia y diferencia de existencias.
- Revisa los historiales de ventas y movimientos, y exporta reportes CSV útiles para Excel.
- Conserva cambios en el almacenamiento local del navegador y permite restaurar los datos de ejemplo.

Las pruebas se ejecutan con `node --test ledger.test.js` (Node.js 18+). No es un sistema de producción: no sincroniza datos entre usuarios ni incluye permisos, base de datos, impuestos o devoluciones. No contiene código, información ni archivos de clientes.
