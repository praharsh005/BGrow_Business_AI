# Data retention & deletion-on-request

This note documents what BGrow persists, for how long, and how a merchant erases it.
It backs the data-retention requirement in `docs/REQUIREMENTS.md §5`.

## What is stored

| Table | Contents | Scope |
| --- | --- | --- |
| `users` | Name, email, bcrypt password hash | Account |
| `stores` | Store profile, city/state, goals, margin defaults | Per store |
| `products`, `customers`, `sales`, `daily_metrics` | Catalogue + reorder levels, buyers, bills, daily aggregates | Per store |
| `stock_movements` | Append-only audit trail of opening stock, receipts, sales and adjustments | Per store |
| `finance_inputs` | Past/present revenue, margins, debt, refinance rate | Per store |
| `chat_messages` | AI copilot user/assistant transcript | Per store |
| `documents` | Reserved audit trail for imports/exports (currently no rows are written) | Per store |

Generated reports, scheme packets and transcripts are streamed from memory. They are
**never written to disk or object storage**, so exported files exist only on the
merchant's device.

## Retention

- **Chat transcripts**: pruned automatically on the next message once older than
  `CHAT_RETENTION_DAYS` (default 90, configurable per environment).
- **Business records** (sales, customers, inventory, finance inputs): retained while the
  account exists, because they are the product itself.
- **Uploaded bill files**: parsed in memory and discarded after the rows are applied.
- **Database backups**: managed by the hosting provider (Neon/Render); operators must
  configure a retention window that matches their policy.

## Deletion on request

`DELETE /api/v1/auth/me` with `{"password": "..."}` erases the account permanently:

1. Password is re-verified (403 otherwise); the action is irreversible.
2. All child rows are deleted explicitly in dependency order: stock movements, chat messages,
   document audit rows, finance inputs, daily metrics, sales, customers, products.
3. The store and user rows are deleted; the token stops working immediately.
4. A 204 response is returned without echoing any personal data.

`DELETE /api/v1/copilot/history` lets a merchant clear only their AI transcript.
