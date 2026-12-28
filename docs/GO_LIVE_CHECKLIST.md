# GYAMI go-live checklist

What has to be set, where each value comes from, and the order to do it in.
Everything below is a value only the business owner can create or choose;
nothing here should ever be committed to the repository.

Live links today (keep working throughout):

- Storefront: `https://gyami-global-skincare-and-products.vercel.app`
- Admin: `https://admin-panel-eight-pi-37.vercel.app/admin` (also reached at
  `<storefront>/admin` through the storefront rewrite)

Both run in demo mode (`VITE_API_MODE=mock`) until step 4.

## 1. Create the Render blueprint

Render dashboard → New → Blueprint → pick this repository. `render.yaml`
creates three things on the free plan in Singapore:

| Resource | What it is |
| --- | --- |
| `gyami-global-api` | NestJS API, at `https://gyami-global-api.onrender.com` |
| `gyami-global-postgres` | PostgreSQL database |
| `gyami-global-throttle` | Redis-compatible Key Value store for rate limiting. `THROTTLE_REDIS_URL` is filled in automatically. |

Render generates `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and
`BANK_DATA_ENCRYPTION_KEY` itself. Note: Render's free Postgres expires after
30 days and the free web service sleeps when idle; move to paid plans before
real customers arrive.

## 2. Values Render asks for on first deploy

| Variable | Value / where to get it |
| --- | --- |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | The real admin login (password 12+ characters). Created once; never reset by later deploys. |
| `CUSTOMER_EMAIL` / `CUSTOMER_PASSWORD` | The owner's own storefront login (password 12+ characters, a different email from the admin). Created once, already verified, so it works before MSG91 is connected. |
| `STORE_PICKUP_PINCODE` | 6-digit pincode of the address Shiprocket collects from. Checkout needs it. See step 3. |

`render.yaml` already holds the website addresses (`CORS_ORIGINS`,
`CUSTOMER_WEB_URL`); add a custom domain there later. Render generates
`METRICS_AUTH_TOKEN`.

Complaint, return and review photos are stored in the Postgres database, so no
storage account is needed. They count towards its 1 GB free limit. To use a
private bucket later, see `DOCUMENT_STORAGE_PROVIDER` in `docs/DEPLOYMENT.md`.

Optional, added in Render → `gyami-global-api` → Environment:
`STORE_BUSINESS_EMAIL`, `STORE_BUSINESS_MOBILE`, `STORE_GSTIN`.

The API refuses to start in production if Redis, the 32-character metrics
token, or HTTPS `CORS_ORIGINS` are missing.

On every start the API now also creates, if missing:

- the admin and customer accounts above,
- one approved **GYAMI Global** store vendor (a locked internal account that
  cannot sign in), which admin-created products are filed under,
- the two starter categories **Skincare** and **Home Care** (only when the
  database has no categories yet),
- the six launch products with their photos, at **zero stock** (only when the
  database has no products; turn off with `STORE_STARTER_CATALOGUE=false`).

The shop therefore looks the same as the demo after the switch, and nobody can
buy a product until the admin enters its stock. Category and
hero-slide images are stored in the database, so redeploys don't lose them.

### Trial data

`STORE_TRIAL_DATA=true` in `render.yaml` adds 14 pretend orders (`TRIAL-1001`
onwards) with payments, refunds, returns and 4 pretend customers. They never
contact Shiprocket or Razorpay and do not change stock, but they do count in the
dashboard, reports and exports. **Before launch, set it to `"false"`**: the next
deploy removes all of them and leaves real orders alone.

The same switch lets the checkout be shown before Shiprocket is connected:

- `STORE_TRIAL_PICKUP_PINCODE` in `render.yaml` holds a **dummy** pickup pincode
  (`443001`). It is used only while `STORE_PICKUP_PINCODE` is empty.
- Delivery costs a flat ₹49 while the Shiprocket login is missing.

Orders placed this way are ordinary orders with real stock, not `TRIAL-` ones,
and removing the trial data does not remove them. To go live, set the warehouse
pincode as `STORE_PICKUP_PINCODE` in Render, add the Shiprocket login, then set
`STORE_TRIAL_DATA` to `"false"`.

## 3. Provider keys (Admin → System status → System configuration)

These are saved encrypted in the database from the admin panel after the first
deploy (or as Render environment variables of the same name). The API starts
without them, but the feature using each one fails until it is set. Checkout
needs Shiprocket for its delivery charge, so **no order can be placed, not even
cash on delivery, until Shiprocket is connected**. New customers cannot
register until Brevo (codes by email) or MSG91 (codes by SMS) is connected.

| Keys | Where to get them | Needed for |
| --- | --- | --- |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay Dashboard → Account & Settings → API Keys (use Test mode keys first, then Live after KYC) | Online payment |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay → Webhooks → add `https://gyami-global-api.onrender.com/api/v1/payments/webhook`, choose a secret, tick payment and refund events | Payment confirmation |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` | Shiprocket → Settings → API → Configure → create an **API user** (separate from the main login) | Shipping labels, tracking |
| `SHIPROCKET_WEBHOOK_SECRET` | Shiprocket → Settings → API → Webhooks: URL `https://gyami-global-api.onrender.com/api/v1/shipments/webhook/courier` (Shiprocket refuses addresses that contain its own name), security token = this secret (sent as `x-api-key`) | Tracking updates |
| `INTERAKT_API_KEY` | Interakt → Settings → Developer Setting → Secret Key. Templates listed in `docs/WHATSAPP_TEMPLATES.md` must be approved in Interakt. | WhatsApp order messages |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` | Brevo → SMTP & API → API Keys (starts with `xkeysib-`; an SMTP key does not work), and a sender verified under Senders | Admin password reset; customer sign-up and password-reset codes by email |
| `MSG91_AUTH_KEY`, `MSG91_WIDGET_ID`, `MSG91_WIDGET_TOKEN` (optional) | MSG91 → OTP → Widget: create a widget; the Widget ID and token are under Client Side Integration; the Auth Key is under the account's Authkey page | Customer codes by SMS instead of email. Once all three are set, SMS replaces email. |

Shiprocket note: the pincode of the active pickup address in Shiprocket must be
the same as `STORE_PICKUP_PINCODE`. The address can have any name. Keep money in
the Shiprocket wallet: booking a courier is refused without it.

To ship an order: Admin → Orders → mark it packed → **Ship with Shiprocket**.
This creates the Shiprocket order, books the courier and requests the pickup.
Print the label in Shiprocket. Scans then move the order to shipped and
delivered. Render's free plan sleeps when idle and can miss a scan, because
Shiprocket does not send it again; correct the status by hand in that case.

## 4. Switch the websites from demo to live

Only after `https://gyami-global-api.onrender.com/api/v1/health/ready`
returns `"status":"ok"`. In Vercel (team skillonit1) → project → Settings →
Environment Variables (Production), then redeploy:

| Vercel project | Set | Remove |
| --- | --- | --- |
| Storefront | `VITE_API_MODE=http`, `VITE_API_URL=https://gyami-global-api.onrender.com/api/v1` | `VITE_DEMO_DATA` if present |
| Admin panel | `VITE_API_BASE_URL=https://gyami-global-api.onrender.com/api/v1` | `VITE_API_MODE` (any value other than `mock` means live) |

Rollback is instant: set `VITE_API_MODE=mock` again and redeploy. The demo
admin login (`admin@gyami.test`) stops working in live mode; use `ADMIN_EMAIL`.

After switching, open each product in Admin → Products, check its price, pack
size, weight and GST rate (18% is a placeholder to confirm with your
accountant), then enter the real stock.

## 5. Smoke test

1. Admin: sign in, enter stock for one product.
2. Storefront: the product is in stock; sign in; checkout with a
   Razorpay test card; order shows in Admin → Orders.
3. Admin: create the shipment; Shiprocket shows the order.
4. Optional: `npm run verify:production-readiness` (see `docs/DEPLOYMENT.md`).

## Still waiting on a decision (not part of go-live code)

- Logo: pick one of the redesign concepts.
- Hero: PR #15 ("soft spotlight") stays open until a hero option is chosen.
- Pack size: bottles say 200 ml, listings say 100 ml. Confirm which is right
  before entering real products.
