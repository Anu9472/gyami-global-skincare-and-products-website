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
| `CORS_ORIGINS` | `https://gyami-global-skincare-and-products.vercel.app,https://admin-panel-eight-pi-37.vercel.app` (comma-separated, HTTPS only, no trailing slash; add a custom domain here later) |
| `CUSTOMER_WEB_URL` | `https://gyami-global-skincare-and-products.vercel.app` |
| `METRICS_AUTH_TOKEN` | Any random string of 32+ characters, e.g. the output of `openssl rand -hex 32`. Only a monitoring tool needs it. |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | The real admin login (password 12+ characters). Created once; never reset by later deploys. |
| `DOCUMENT_STORAGE_S3_BUCKET` | A **private** bucket for KYC, complaint, return and review photos. AWS S3 (bucket in `ap-south-1`) or Cloudflare R2. |
| `DOCUMENT_STORAGE_S3_REGION` | e.g. `ap-south-1` for AWS Mumbai, `auto` for R2 |
| `DOCUMENT_STORAGE_S3_ENDPOINT` | Leave blank for AWS. For R2: `https://<account-id>.r2.cloudflarestorage.com` |
| `DOCUMENT_STORAGE_S3_ACCESS_KEY_ID` / `..._SECRET_ACCESS_KEY` | An IAM user (AWS) or R2 API token limited to that one bucket: object read/write plus `ListBucket`. |
| `DOCUMENT_STORAGE_S3_KMS_KEY_ID` | Leave blank (AES256 encryption is already on). |
| `STORE_BUSINESS_EMAIL`, `STORE_BUSINESS_MOBILE`, `STORE_GSTIN` | Optional. GYAMI's own business details on its store record. |
| `STORE_PICKUP_PINCODE` | 6-digit pincode of the warehouse Shiprocket collects from. See step 3. |

The API refuses to start in production if Redis, the 32-character metrics
token, the S3 bucket and region, or HTTPS `CORS_ORIGINS` are missing. The
health check (`/api/v1/health/ready`) also fails until the S3 bucket is
reachable.

On every start the API now also creates, if missing:

- the admin account above,
- one approved **GYAMI Global** store vendor (a locked internal account that
  cannot sign in), which admin-created products are filed under,
- the two starter categories **Skincare** and **Home Care** (only when the
  database has no categories yet).

So the admin can add products straight after the first deploy. Category and
hero-slide images are stored in the database, so redeploys don't lose them.

## 3. Provider keys (Admin → System status → System configuration)

These are saved encrypted in the database from the admin panel after the first
deploy (or as Render environment variables of the same name). The API starts
without them, but the feature using each one fails until it is set.

| Keys | Where to get them | Needed for |
| --- | --- | --- |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay Dashboard → Account & Settings → API Keys (use Test mode keys first, then Live after KYC) | Online payment |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay → Webhooks → add `https://gyami-global-api.onrender.com/api/v1/payments/webhook`, choose a secret, tick payment and refund events | Payment confirmation |
| `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` | Shiprocket → Settings → API → Configure → create an **API user** (separate from the main login) | Shipping labels, tracking |
| `SHIPROCKET_WEBHOOK_SECRET` | Shiprocket → Settings → API → Webhooks: URL `https://gyami-global-api.onrender.com/api/v1/shipments/webhook/shiprocket`, security token = this secret (sent as `x-api-key`) | Tracking updates |
| `INTERAKT_API_KEY` | Interakt → Settings → Developer Setting → Secret Key. Templates listed in `docs/WHATSAPP_TEMPLATES.md` must be approved in Interakt. | WhatsApp order messages |
| `MSG91_AUTH_KEY`, `MSG91_WIDGET_ID`, `MSG91_WIDGET_TOKEN` | MSG91 → OTP → Widget: create a widget; the Widget ID and token are under Client Side Integration; the Auth Key is under the account's Authkey page | Customer mobile OTP login |

Shiprocket note: the API sends the store's pickup pincode as Shiprocket's
`pickup_location`, so name the Shiprocket pickup address exactly the same as
`STORE_PICKUP_PINCODE` (e.g. `110001`).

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

After switching, add the real products in Admin → Products (the demo catalogue
is browser-only data and does not carry over).

## 5. Smoke test

1. Admin: sign in, add one product with photos and stock.
2. Storefront: product appears; sign in with mobile OTP; checkout with a
   Razorpay test card; order shows in Admin → Orders.
3. Admin: create the shipment; Shiprocket shows the order.
4. Optional: `npm run verify:production-readiness` (see `docs/DEPLOYMENT.md`).

## Still waiting on a decision (not part of go-live code)

- Logo: pick one of the redesign concepts.
- Hero: PR #15 ("soft spotlight") stays open until a hero option is chosen.
- Pack size: bottles say 200 ml, listings say 100 ml. Confirm which is right
  before entering real products.
