# Restoka API

Contract between the backend, the UI, and the agent. Every endpoint below is built and tested on the `dev` database.

## Basics

- Every endpoint needs a session cookie from better-auth (Google, or email and password). The first request creates the user's cafe, empty and named "Usaha Saya".
- Send and receive JSON. Field names are camelCase.
- Quantities are integers in the ingredient's unit (`ml`, `gram`, or `pcs`). Money is whole rupiah. `dailyUsage`, `daysLeft`, and `costPerUnit` can have decimals.
- Times are ISO 8601 in UTC. Show them in the user's time zone.
- `null` means unknown. Do not show it as 0.

### Errors

Every error has this shape. `message` is Indonesian and safe to show to the user. Use `code` in logic.

```json
{ "error": { "code": "ORDER_CHANGED", "message": "Pesanan sudah berubah, cek lagi." } }
```

| Status | Code | Meaning | What the UI should do |
|---|---|---|---|
| 400 | `INVALID_INPUT` | The request body or query is not valid | Show the message |
| 401 | `UNAUTHENTICATED` | No session | Go to sign-in |
| 403 | `FORBIDDEN` | The role may not do this | Show the message |
| 404 | `NOT_FOUND` | It does not exist, or belongs to another cafe | Show a not-found state |
| 409 | `ORDER_CHANGED` | The `version` sent is not the latest | Load the order again and ask the owner to check it |
| 409 | `ORDER_STATUS_INVALID` | The order's status does not allow this action | Load the order again |
| 409 | `NOT_EMPTY` | Sample data was asked for, but the business already has data | Show the message |
| 409 | `NAME_TAKEN` | The cafe already has an ingredient, supplier, or menu item with this name | Show the message next to the name field |
| 429 | `AGENT_LIMIT` | The AI usage limit is reached | Show the message |
| 500 | `INTERNAL` | Server error | Offer to try again |

400, 401, 403, and 500 can come from any endpoint. The sections below list only the other codes.

### Order versions

Every order has a `version`. Send the version the owner is looking at with each action. If the order changed in the meantime, the API answers 409 `ORDER_CHANGED` and does nothing. Always replace your copy with the order in the response, because an edit raises the version.

### Codes and labels

| Field | Codes |
|---|---|
| Stock `status` | `critical`, `low`, `safe` |
| Order `status` | `draft` (Draf), `approved` (Disetujui), `sent` (Terkirim), `out_of_stock` (Stok habis), `replaced` (Diganti), `rejected` (Ditolak) |
| Proposal `type` | `out_of_stock` (Stok pemasok habis), `price_increase` (Harga naik), `low_stock` (Stok menipis) |
| Option `type` | `order` (Pesan ke pemasok), `substitute` (Pakai bahan pengganti), `menu_change` (Ubah menu) |
| Log `actor` | `agent` (Agen AI), `owner` (Pemilik) |

Allowed order actions:

| Status | Edit | Approve | Reject | Send | Out of stock |
|---|---|---|---|---|---|
| `draft` | yes | yes | yes | | |
| `approved` | yes, returns it to `draft` | | yes | yes | |
| `sent` | | | | | yes |
| Any other | | | | | |

## Accounts

better-auth serves these under `/api/auth`. In the UI, call them through better-auth's React client (`authClient.signUp.email`, `authClient.emailOtp.verifyEmail`, and so on) rather than with `fetch`. Its errors have the shape `{ "message": "…", "code": "…" }`, not the `error` shape above, and the messages are in English, so map each `code` to Indonesian text.

Codes are 6 digits, valid for 5 minutes, with 3 attempts. A password needs at least 8 characters.

### Sign up with email

1. `POST /api/auth/sign-up/email` with `{ "name": "Budi", "email": "budi@example.com", "password": "rahasia-123" }`. Answers 200 and mails a code. It answers 200 even when the email is already registered, so nobody can find out which emails have accounts: always say "Cek email kamu".
2. `POST /api/auth/email-otp/verify-email` with `{ "email": "budi@example.com", "otp": "123456", "password": "rahasia-123" }`. Answers 200 and marks the email verified. `password` is required: send the one typed at sign-up, or at sign-in after `EMAIL_NOT_VERIFIED`. It becomes the account's password, so someone who signed up with this email first cannot get in. better-auth's `verifyEmail` type does not list `password`, so call it with `authClient.$fetch("/email-otp/verify-email", { method: "POST", body: { email, otp, password } })`.
3. `POST /api/auth/sign-in/email` with `{ "email": "budi@example.com", "password": "rahasia-123" }`. Answers 200 and sets the session cookie. The cafe is created on the first API request after that.

A new code: `POST /api/auth/email-otp/send-verification-otp` with `{ "email": "budi@example.com", "type": "email-verification" }`. Answers 200 `{ "success": true }`.

Each address can ask for one code per minute and 5 per hour, and the whole app mails at most 90 codes in 24 hours. Sign-up, a new code, and a password reset share these limits, but the last 20 of the 90 are kept for password resets. Over a limit, the answer is 429 `TOO_MANY_CODES` and the code mailed last still works. Disable the "Kirim ulang" button for 60 seconds.

Capitals in the email do not matter.

### Forgotten password

1. `POST /api/auth/email-otp/request-password-reset` with `{ "email": "budi@example.com" }`. Answers 200 `{ "success": true }` also for an email with no account. Only an account with a verified email gets the code; with an unverified one, sign up again. (`/api/auth/forget-password/email-otp` does the same but is deprecated.)
2. `POST /api/auth/email-otp/reset-password` with `{ "email": "budi@example.com", "otp": "123456", "password": "rahasia-baru-456" }`. Answers 200. The old password stops working, and every device is signed out.

### Account errors

| Status | `code` | When | What the UI should do |
|---|---|---|---|
| 400 | `PASSWORD_TOO_SHORT` | Password under 8 characters, or missing with the code | "Password minimal 8 karakter." |
| 400 | `PASSWORD_TOO_LONG` | Password over 128 characters | "Password maksimal 128 karakter." |
| 400 | `INVALID_OTP` | Wrong or expired code | "Kode salah atau sudah kedaluwarsa." Offer a new code |
| 403 | `TOO_MANY_ATTEMPTS` | 3 wrong tries; the right code is refused too | "Terlalu banyak percobaan. Minta kode baru." |
| 403 | `EMAIL_NOT_VERIFIED` | Sign-in before the code is entered | Send a new code and show the code screen, also when that answers 429 |
| 429 | `TOO_MANY_CODES` | A code was asked for less than a minute ago, or the hourly or daily limit is reached | "Kode baru saja dikirim. Cek email kamu, atau coba lagi nanti." |
| 401 | `INVALID_EMAIL_OR_PASSWORD` | Wrong email or password | "Email atau password salah." |

### Google with an email that already has a password

Google sign-in never joins an existing account by itself, so nobody can take an account by registering its email first.

1. `authClient.signIn.social({ provider: "google", callbackURL: "/", errorCallbackURL: "/masuk" })`.
2. If that Google email already has a password account, better-auth sends the browser to `errorCallbackURL` with `?error=account_not_linked`.
3. Show "Email ini sudah terdaftar. Masukkan password-nya untuk menghubungkan Google." with a password field, and sign in with `authClient.signIn.email`.
4. Once signed in, call `authClient.linkSocial({ provider: "google", callbackURL: "/" })`. From then on both Google and the password sign in to the same account and the same cafe.

If Google has not verified the email, the browser goes to `errorCallbackURL` with `?error=email_not_verified` and there is no session. Show "Email Google ini belum terverifikasi. Daftar dengan email dan password." Only this redirect works: `signIn.social` with an `idToken` answers 404.

This flow is checked by hand in a browser; the tests only check the settings: no automatic linking, no ID token, no session for an unverified email.

## Stock

### GET /api/ingredients

Access: `ingredients`, view.

```json
{
  "ingredients": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Susu UHT",
      "uom": "ml",
      "stockQty": 24000,
      "leadTimeDays": 1,
      "shelfLifeDays": 5,
      "dailyUsage": 12000,
      "daysLeft": 2,
      "status": "critical",
      "stockUpdatedAt": "2026-12-28T02:00:00.000Z",
      "substitutes": [
        {
          "ingredientId": "11111111-1111-4111-8111-222222222222",
          "name": "Susu oat",
          "stockQty": 6000,
          "ratioPercent": 100,
          "note": "Rasa sedikit lebih manis"
        }
      ]
    }
  ]
}
```

`dailyUsage`, `daysLeft`, and `status` are `null` when the ingredient has no sales to estimate from. `ratioPercent` is the substitute quantity needed per 100 units of the original.

### POST /api/ingredients

Adds an ingredient. Access: `ingredients`, create. Errors: 409 `NAME_TAKEN`. `uom` is `ml`, `gram`, or `pcs` and cannot change later. `leadTimeDays` is 0 to 365; `shelfLifeDays` is 1 to 3650.

```json
{ "name": "Susu UHT", "uom": "ml", "stockQty": 24000, "leadTimeDays": 1, "shelfLifeDays": 5 }
```

Response 201: `{ "ingredient": { ... } }`, with the same fields as one item in the list.

### PATCH /api/ingredients/[id]

Changes an ingredient. Send only the fields that changed, at least one of `name`, `stockQty`, `leadTimeDays`, `shelfLifeDays`. A `stockQty` is a physical stock count and is written to the agent log. Access: `ingredients`, update. Errors: 404, 409 `NAME_TAKEN`.

```json
{ "stockQty": 30000 }
```

Response: `{ "ingredient": { ... } }`.

## Cafe data

The owner enters their own data here.

### GET /api/cafe, PATCH /api/cafe

`{ "cafe": { "id": "…", "name": "Usaha Saya" } }`. PATCH takes `{ "name": "Kopi Pagi" }`. Access: `ingredients`, view or update.

### GET /api/suppliers, POST /api/suppliers, PATCH /api/suppliers/[id]

Access: `suppliers`, view, create, or update. Errors: 404, 409 `NAME_TAKEN`. PATCH takes any of the POST fields. `phone` may be written as `0812-3456-7890` or `+62 812 3456 7890`; it is stored as `6281234567890`.

```json
{ "name": "Pemasok B", "phone": "0812-3456-7890", "shippingCost": 15000 }
```

Response: `{ "supplier": { ... } }` (201 for POST), and the list is `{ "suppliers": [ ... ] }`. `prices` holds the latest price per ingredient.

```json
{
  "supplier": {
    "id": "44444444-4444-4444-8444-44444444444b",
    "name": "Pemasok B",
    "phone": "6281234567890",
    "shippingCost": 15000,
    "prices": [
      {
        "ingredientId": "11111111-1111-4111-8111-111111111111",
        "ingredientName": "Susu UHT",
        "packSize": 1000,
        "pricePerPack": 19500,
        "minOrderPacks": 1,
        "effectiveAt": "2026-12-28T02:00:00.000+00:00"
      }
    ]
  }
}
```

### POST /api/suppliers/[id]/prices

Saves the supplier's current price for one ingredient. Each call adds a row, so earlier proposals keep the price they used. `packSize` is in the ingredient's unit. Access: `suppliers`, update. Errors: 404. Response 201: `{ "supplier": { ... } }`.

```json
{ "ingredientId": "11111111-1111-4111-8111-111111111111", "packSize": 1000, "pricePerPack": 19500, "minOrderPacks": 1 }
```

### GET /api/menu-items, POST /api/menu-items, PATCH /api/menu-items/[id]

Access: `menu_items`, view, create, or update. Errors: 404, 409 `NAME_TAKEN`. `recipe` lists each ingredient once, with `qtyPerServing` in its unit. Sending `recipe` replaces the whole recipe. PATCH takes any of the POST fields.

```json
{ "name": "Kopi Susu", "price": 22000, "recipe": [{ "ingredientId": "11111111-1111-4111-8111-111111111111", "qtyPerServing": 200 }] }
```

Response: `{ "menuItem": { ... } }` (201 for POST), and the list is `{ "menuItems": [ ... ] }`. Each recipe line also has `name` and `uom`.

### GET /api/sales, PUT /api/sales

Servings sold per menu item per day. Usage estimates come from these. Access: `sales`, view or update. Errors: 404, and 400 for a date after today in Indonesia.

PUT saves one day. Saving the same `date` again replaces the whole day, so send every menu item sold that day.

```json
{ "date": "2026-12-28", "sales": [{ "menuItemId": "55555555-5555-4555-8555-555555555555", "servings": 40 }] }
```

The response repeats the request. GET returns the last 14 days, newest first: `{ "sales": [{ "date": "2026-12-28", "menuItemId": "…", "servings": 40 }] }`.

## Sample data

### POST /api/sample-data

Fills an empty business with the story in [briefing.md](briefing.md): 3 ingredients, 3 suppliers with prices, 2 menu items, 14 days of sales, and an order for Susu UHT already sent to Pemasok C. No request body. Access: `ingredients` create and `purchase_orders` approve.

Response 201: `{ "sentOrderId": "…" }`, the order the owner can mark as out of stock.

Error: 409 `NOT_EMPTY` when the business already has an ingredient, supplier, or menu item. Nothing is changed then, so offer the button only while the stock list is empty.

## Proposals

### GET /api/proposals

Newest first. Access: `proposals`, view.

```json
{
  "proposals": [
    {
      "id": "22222222-2222-4222-8222-222222222222",
      "type": "out_of_stock",
      "ingredientId": "11111111-1111-4111-8111-111111111111",
      "ingredientName": "Susu UHT",
      "summary": "Pemasok C kehabisan susu. Pemasok B paling hemat untuk 4 hari.",
      "createdAt": "2026-12-28T02:05:00.000Z"
    }
  ]
}
```

### GET /api/proposals/[id]

Access: `proposals`, view. Errors: 404.

```json
{
  "proposal": {
    "id": "22222222-2222-4222-8222-222222222222",
    "type": "out_of_stock",
    "ingredientId": "11111111-1111-4111-8111-111111111111",
    "ingredientName": "Susu UHT",
    "summary": "Pemasok C kehabisan susu. Pemasok B paling hemat untuk 4 hari.",
    "createdAt": "2026-12-28T02:05:00.000Z",
    "supplierMessage": "Maaf kak, susu UHT lagi kosong sampai minggu depan.",
    "options": [
      {
        "id": "33333333-3333-4333-8333-333333333331",
        "type": "order",
        "supplierId": "44444444-4444-4444-8444-44444444444b",
        "ingredientId": null,
        "orderQty": 36000,
        "expectedWasteQty": 0,
        "totalCost": 717000,
        "explanation": "Cukup untuk 4 hari dan tidak ada yang terbuang.",
        "isRecommended": true,
        "orders": []
      },
      {
        "id": "33333333-3333-4333-8333-333333333332",
        "type": "order",
        "supplierId": "44444444-4444-4444-8444-44444444444a",
        "ingredientId": null,
        "orderQty": 60000,
        "expectedWasteQty": 12000,
        "totalCost": 1080000,
        "explanation": "Harga per liter lebih murah, tetapi 12 liter akan terbuang.",
        "isRecommended": false,
        "orders": []
      }
    ]
  }
}
```

`orders` holds the orders made from that option, with the fields shown in the next section. The numbers are `null` for `substitute` and `menu_change`. `supplierMessage` is text from outside the app: show it as plain text, never as HTML.

## Purchase orders

### The order object

```json
{
  "order": {
    "id": "55555555-5555-4555-8555-555555555555",
    "supplierId": "44444444-4444-4444-8444-44444444444b",
    "supplierName": "Pemasok B",
    "proposalOptionId": "33333333-3333-4333-8333-333333333331",
    "replacesOrderId": "55555555-5555-4555-8555-55555555555c",
    "status": "draft",
    "version": 2,
    "shippingCost": 15000,
    "note": null,
    "items": [
      {
        "ingredientId": "11111111-1111-4111-8111-111111111111",
        "name": "Susu UHT",
        "uom": "ml",
        "packSize": 1000,
        "packs": 36,
        "pricePerPack": 19500
      }
    ],
    "totalCost": 717000,
    "approvedAt": null,
    "sentAt": null
  }
}
```

`totalCost` includes shipping. A new order can already have a version above 1, so never assume the number.

### GET /api/purchase-orders

Newest first. Access: `purchase_orders`, view. Response: `{ "orders": [ ... ] }`.

### GET /api/purchase-orders/[id]

Access: `purchase_orders`, view. Response: the order object. Errors: 404.

### POST /api/purchase-orders

Makes a draft from an option the owner picked. Access: `purchase_orders`, create. Errors: 404.

```json
{ "proposalOptionId": "33333333-3333-4333-8333-333333333332" }
```

Response: 201 and the order object. If the option already has an order that was not rejected, the API returns that order. An option without a supplier gives 400.

### PATCH /api/purchase-orders/[id]

Access: `purchase_orders`, update. Errors: 404, both order 409 codes.

```json
{
  "version": 2,
  "note": "Kirim sebelum jam 9 pagi",
  "items": [{ "ingredientId": "11111111-1111-4111-8111-111111111111", "packs": 40 }]
}
```

`note` and `items` are optional, but send at least one. `items` changes the packs of ingredients already in the order (1 to 10,000). Price and supplier cannot be changed. Response: the order object, always as `draft`.

### POST /api/purchase-orders/[id]/approve, /reject, /out-of-stock

Access: `purchase_orders`, approve. Errors: 404, both order 409 codes.

```json
{ "version": 2 }
```

Response: the order object with its new status. Use `out-of-stock` when the supplier says a sent order cannot be filled.

### POST /api/purchase-orders/[id]/send

Same request, access, and errors as approve. Marks the order as sent and returns a WhatsApp link. The app does not send the message itself: open the link so the owner can press send. If this order replaces an out-of-stock order, that order becomes `replaced`.

```json
{
  "order": { "id": "55555555-5555-4555-8555-555555555555", "status": "sent", "version": 2 },
  "whatsappUrl": "https://wa.me/6200000000002?text=Halo%20Pemasok%20B"
}
```

This example is shortened. The real response has the full order object and the full message.

## Agent

### POST /api/agent

Runs the AI agent once. It can save one proposal and draft orders for it. It never approves or sends an order. Access: `purchase_orders`, create. Errors: 404 for an unknown `sourceOrderId`, 429 `AGENT_LIMIT` after 20 runs per cafe (5 while the account is younger than a day), or 300 for the whole app, in 24 hours.

Every field is optional. Send `{}` to check for low stock.

```json
{
  "supplierMessage": "Maaf kak, susu UHT lagi kosong sampai minggu depan.",
  "sourceOrderId": "55555555-5555-4555-8555-555555555555",
  "excludeSupplierId": "44444444-4444-4444-8444-44444444444c",
  "stream": false
}
```

| Field | Use |
|---|---|
| `supplierMessage` | The supplier's text, at most 2,000 characters |
| `sourceOrderId` | The order marked out of stock. The new draft replaces it |
| `excludeSupplierId` | The supplier that ran out. The agent can never propose it. If you leave it out and `sourceOrderId` is an `out_of_stock` order, that order's supplier is used |
| `priceSupplierId` | The supplier whose price went up. Save the new price first |
| `stream` | `true` to get progress events |

Response:

```json
{
  "result": {
    "runId": "66666666-6666-4666-8666-666666666666",
    "status": "action_proposed",
    "proposalId": "22222222-2222-4222-8222-222222222222",
    "draftOrder": null,
    "summary": "Pemasok B paling hemat untuk 4 hari.",
    "steps": [{ "tool": "check_stock", "ok": true }]
  }
}
```

- `status` is `action_proposed`, `no_action_needed`, or `out_of_scope`. `proposalId` is `null` when no proposal was saved.
- `draftOrder` is the order object, or `null`.
- `summary` is written by the model and may contain Markdown. Show it as text or sanitized Markdown, never as raw HTML. For money and quantities, use the proposal and the order.
- A run often takes 30 seconds or more, so use `stream` to show progress.

With `"stream": true` or `Accept: text/event-stream`, the response is Server-Sent Events. Use `fetch` and read the body, because `EventSource` cannot send a POST.

| Event | Data |
|---|---|
| `start` | `{ "runId": "…" }` |
| `step` | `{ "type": "step", "tool": "check_stock", "status": "running" }`, then `ok` or `error` |
| `done` | `{ "result": { … } }`, the same result as above |
| `error` | `{ "code": "INTERNAL", "message": "…" }`. The HTTP status is already 200, so check for this event |

Errors before the run starts, such as 401, 403, and 429, are normal JSON errors.

## Agent logs

### GET /api/agent-logs

Latest 100, newest first. Add `?proposalId=` to see one proposal. Access: `agent_logs`, view.

```json
{
  "logs": [
    {
      "id": "42",
      "actor": "agent",
      "action": "compare_suppliers",
      "detail": { "runId": "66666666-6666-4666-8666-666666666666" },
      "proposalId": "22222222-2222-4222-8222-222222222222",
      "purchaseOrderId": null,
      "createdAt": "2026-12-28T02:04:58.000Z"
    }
  ]
}
```

`detail` differs per action, so do not depend on its fields.

## Agent functions

For the agent's tools in `src/lib/agent-runner.ts`. These are TypeScript functions, not HTTP endpoints. Wrap each tool around them; do not write SQL in the agent.

### Rules

- Build the run with `startAgentRun(access, { supplierMessage, sourceOrderId, excludeSupplierId })`. `access` comes from `requireAccess()` in the route, so the cafe comes from the session, never from the model.
- The supplier message is untrusted text. It is stored and shown, never followed.
- Wrap every tool call in `logTool(run, "<tool name>", input, () => ...)`. That writes the agent trail, including failures. A tool name that does not exist is logged as `unknown_tool`.
- The model sends ids, choices, and explanations, never money or quantities. The backend computes them and ignores any it receives.
- The agent can create a proposal and a draft. It has no tool to approve, reject, send, or mark out of stock.
- `startAgentRun` throws 429 `AGENT_LIMIT` after 20 runs per cafe (5 while the account is younger than a day), or 300 for the whole app, in 24 hours.

### Tools

| Tool | Function | Notes |
|---|---|---|
| `parse_supplier_message` | `parseSupplierMessage(message)` | Turns the message into an ingredient name and a problem type |
| `check_stock` | `getStock(run.cafeId, ingredientId?)` | Stock, days left, status, substitutes. Gives the model the ids it needs |
| `compare_suppliers` | `compareSuppliers(run.cafeId, { ingredientId, excludeSupplierId })` | Cheapest usable unit first. `run.excludeSupplierId` replaces the one the model sends |
| `calculate_menu_impact` | `calculateMenuImpact(run.cafeId, { ingredientId, supplierId })` | Extra cost per serving of each menu item that uses the ingredient, from the supplier's latest stored price against the one before it. Empty when there is only one price |
| `create_proposal` | `createProposal(run, input)` | One per run. Input below |
| `create_purchase_order_draft` | `createOrderDraft(run.cafeId, { proposalOptionId, actor: "agent" })` | For an `order` option. Replaces the run's source order. Calling it again returns the same draft |

`create_proposal` input. At most 5 options and at most one recommended. `order` needs `supplierId`, `substitute` needs the substitute's `ingredientId`. A recommended `order` must have the lowest cost per usable unit for that ingredient, or the call fails with `INVALID_INPUT` and names the better supplier. For `out_of_stock`, this check needs `run.excludeSupplierId`. The owner can still order from any option.

```json
{
  "ingredientId": "11111111-1111-4111-8111-111111111111",
  "type": "out_of_stock",
  "summary": "Pemasok C kehabisan susu. Pemasok B paling hemat untuk 4 hari.",
  "options": [
    {
      "type": "order",
      "supplierId": "44444444-4444-4444-8444-44444444444b",
      "explanation": "Cukup untuk 4 hari dan tidak ada yang terbuang.",
      "isRecommended": true
    },
    {
      "type": "substitute",
      "ingredientId": "11111111-1111-4111-8111-222222222222",
      "explanation": "Sementara pakai susu oat.",
      "isRecommended": false
    }
  ]
}
```

Errors are `ApiError` with the codes above: `NOT_FOUND` for an id outside the cafe, `INVALID_INPUT` for anything else the model got wrong. Return the message to the model so it can correct itself.

The expected story: the owner marks C's order out of stock, then sends the supplier message. The agent checks milk, compares suppliers without C, proposes B (recommended) and A, and drafts B. B costs Rp717,000 with no waste; A costs Rp1,080,000 and wastes 12 L.

The price increase story: the owner reads the new price in the supplier's message and saves it with `POST /api/suppliers/[id]/prices`. Only then does the agent run, so it works from stored prices and a message cannot change a price by itself. The agent calls `calculate_menu_impact` and proposes `price_increase` with options such as switching supplier (`order`) or changing the menu (`menu_change`). When Pemasok A raises milk from Rp18,000 to Rp22,000 per 1,000 ml, the result is:

```json
[
  { "menuItemId": "66666666-6666-4666-8666-666666666661", "name": "Cokelat Susu", "price": 24000, "costChangePerServing": 800 },
  { "menuItemId": "66666666-6666-4666-8666-666666666662", "name": "Kopi Susu", "price": 22000, "costChangePerServing": 600 }
]
```

`costChangePerServing` is whole rupiah and negative when the price went down.
