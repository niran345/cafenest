# CafeNest API

Both servers (`backend/` Spring Boot and `mock-api/` Node) implement the same contract. Default port **8081**.

## Guest endpoints (no key, used by guests' phones and the kiosk)
| Method & path | What it does |
|---|---|
| `GET /api/public/menu` | Café details, categories, items (no costs or stock counts; `left` when 5 or fewer), option groups, table names |
| `POST /api/public/orders` | Place an order. Body: `{ table, type, lines: [{ itemId, qty, options: [optionId], note }], tipPct or tipAmount, customer: { name, phone }, note, source }`. Prices are worked out on the server from the menu. **201** with the order, **422** `{ errors: [...] }` when something is sold out, missing or invalid |
| `GET /api/public/orders/{id}` | Status of one order (no customer details) |
| `POST /api/public/calls` | `{ table, kind: "waiter" \| "bill" }`: call staff or request the bill |

Guest writes are limited to 30 per minute per IP address (`CAFENEST_GUEST_LIMIT`) and 20 open orders per table.

## Staff endpoints (header `X-API-Key`)
| Method & path | What it does |
|---|---|
| `GET /api/health` | Health check (no key) |
| `GET /api/workspace` | The whole café (menu, tables, orders, customers, settings). **404** until the first upload |
| `PUT /api/workspace` | Save a staff device's café. Orders, calls and customers are **merged by id** (newest `updatedAt` wins), so guest orders are never lost |
| `GET /api/summary` | Today's orders, sales, tips, average, open orders and calls |

Staff devices poll `/api/workspace` every 5 seconds and push their changes about half a second after each edit.

## Examples
```bash
curl localhost:8081/api/public/menu
curl -X POST localhost:8081/api/public/orders -H 'content-type: application/json' \
  -d '{"table":"T4","lines":[{"itemId":"latte","qty":1,"options":["size-m","milk-oat"]}],"tipPct":18}'
curl localhost:8081/api/summary -H 'X-API-Key: change-me'
```
