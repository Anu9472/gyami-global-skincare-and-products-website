import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  BarChart3,
  Bell,
  Boxes,
  FileClock,
  Gavel,
  Image as ImageIcon,
  Layers3,
  LogOut,
  Menu,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCcw,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  WalletCards,
  X,
  Upload,
  UserCog,
  Users,
  Download,
} from "lucide-react";
import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import {
  Link,
  NavLink,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { api, assetUrl, isDemoMode, money, wakeServer } from "./api";
import { DEMO_ADMIN_CREDENTIALS, useAuth } from "./auth";
import { Async, Head, Status } from "./components";
import { read } from "./exportData";
import { categoryFilter, complaintFilter, orderFilter, productFilter, refundFilter, resourceFilters, returnFilter, reviewFilter } from "./filterConfigs";
import { loadRecent, useListFilter } from "./listFilter";
import { FilteredList } from "./ListFilterBar";
import { HomeHeroSlides } from "./HomeHeroSlides";
import { ProductEditor, type EditableProduct } from "./ProductEditor";
import { FulfilmentActions } from "./FulfilmentActions";
import { ExportCenter } from "./ExportCenter";
import { AccountPage, AuthShell, ForgotPassword, ResetPassword } from "./Account";
const nav = [
  ["/", "Dashboard", BarChart3],
  ["/customers", "Customers", Users],
  ["/products", "Products", ShoppingBag],
  ["/categories", "Categories", Layers3],
  ["/homepage", "Homepage hero", ImageIcon],
  ["/orders", "Orders", PackageCheck],
  ["/payments", "Payments", WalletCards],
  ["/shipments", "Shipments", Truck],
  ["/refunds", "Refunds", RefreshCcw],
  ["/returns", "Returns", RotateCcw],
  ["/replacements", "Replacements", Boxes],
  ["/reviews", "Reviews", Star],
  ["/complaints", "Complaints", Gavel],
  ["/notifications", "Notifications", Bell],
  ["/provider-events", "Provider events", FileClock],
  ["/reports", "Reports", BarChart3],
  ["/export", "Export data", Download],
  ["/audit", "Audit logs", FileClock],
  ["/settings", "System status", Settings],
  ["/account", "My account", UserCog],
] as const;
class PageBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Admin page rendering failed", error, info.componentStack);
  }
  override render() {
    if (this.state.error)
      return (
        <div className="state error">
          <strong>This page could not be displayed</strong>
          <span>{this.state.error.message}</span>
          <button onClick={() => this.setState({ error: null })}>Retry</button>
          <Link to="/">Return to dashboard</Link>
        </div>
      );
    return this.props.children;
  }
}
function Protected() {
  const { session } = useAuth();
  const location = useLocation();
  return session ? (
    <Outlet />
  ) : (
    <Navigate to="/login" replace state={{ from: location.pathname }} />
  );
}
function Layout() {
  const [open, setOpen] = useState(false);
  const { session, logout } = useAuth();
  const location = useLocation();
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const closeAtDesktop = () => {
      if (window.innerWidth > 900) setOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", closeAtDesktop);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", closeAtDesktop);
    };
  }, [open]);
  return (
    <div className="shell">
      <aside className={open ? "open" : ""}>
        <div className="brand">
          <span>G</span>
          <div>
            <strong>GYAMI Global</strong>
            <small>Marketplace administration</small>
          </div>
          <button
            aria-label="Close navigation menu"
            onClick={() => setOpen(false)}
          >
            <X />
          </button>
        </div>
        <nav>
          {nav.map(([to, label, Icon]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setOpen(false)}
            >
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
        <button className="logout" onClick={() => void logout()}>
          <LogOut />
          Sign out
        </button>
      </aside>
      <section className="work">
        <header>
          <button
            className="menu"
            aria-label="Open navigation menu"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </button>
          <div>
            <small>{isDemoMode ? "DEMO MODE · TEST DATA, CHANGES ARE NOT SAVED" : "SECURE ADMIN SESSION"}</small>
            <strong>{session?.user.email ?? "Administrator"}</strong>
          </div>
        </header>
        <main>
          <PageBoundary key={location.pathname}>
            <Outlet />
          </PageBoundary>
        </main>
      </section>
      {open && (
        <button
          className="admin-scrim"
          aria-label="Close navigation overlay"
          onClick={() => setOpen(false)}
        />
      )}
    </div>
  );
}
function Login() {
  const { session, login, notice } = useAuth();
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [slow, setSlow] = useState(false);
  const navTo = useNavigate();
  useEffect(wakeServer, []);
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => setSlow(true), 4000);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [pending]);
  if (session) return <Navigate to="/" />;
  return (
    <AuthShell>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          setError("");
          setPending(true);
          void login(id, password)
            .then(() => void navTo("/"))
            .catch((reason: unknown) =>
              setError(
                reason instanceof Error ? reason.message : "Login failed",
              ),
            )
            .finally(() => setPending(false));
        }}
      >
        <ShieldCheck />
        <h2>Administrator sign in</h2>
        <p>Use your administrator email and password.</p>
        {notice && <span className="form-success" role="status">{notice}</span>}
        <label>
          Email or mobile
          <input
            value={id}
            onChange={(e) => setId(e.target.value)}
            autoComplete="username"
          />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {error && <span className="form-error" role="alert">{error}</span>}
        {slow && <span className="form-success" role="status">The server is waking up. This can take up to a minute.</span>}
        {(import.meta.env.DEV || isDemoMode) && <div className="demo-credentials" role="note"><strong>Temporary test login</strong><span>{DEMO_ADMIN_CREDENTIALS.email}</span><span>{DEMO_ADMIN_CREDENTIALS.password}</span></div>}
        <button className="primary" disabled={pending}>{pending ? "Signing in…" : "Sign in securely"}</button>
        <Link className="auth-link" to="/forgot-password">Forgot password?</Link>
      </form>
    </AuthShell>
  );
}
interface Dashboard {
  customers: number;
  vendors: number;
  activeVendors: number;
  pendingVendors: number;
  products: number;
  pendingProducts: number;
  orders: number;
  vendorOrders: number;
  sales: string | number;
  commission: string | number;
  revenue: string | number;
  settlements: string | number;
  refunds: string | number;
  complaints: number;
  reviews: number;
  inventory: number;
  failedProviderEvents: number;
  processingProviderEvents: number;
}
/** Vendor-marketplace figures that GYAMI Global no longer shows to administrators. */
const hiddenVendorMetrics = new Set([
  "vendors",
  "activeVendors",
  "pendingVendors",
  "vendorOrders",
  "commission",
  "settlements",
]);
function DashboardPage() {
  const q = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () => api.get<Dashboard>("/admin/dashboard"),
  });
  return (
    <>
      <Head
        title="Marketplace overview"
        subtitle="Backend-driven operational metrics and queues requiring attention."
      />
      <Async query={q}>
        {q.data && (
          <div className="metrics">
            {Object.entries(q.data).filter(([key]) => !hiddenVendorMetrics.has(key)).map(([key, value]) => (
              <article key={key}>
                <span>{key.replace(/([A-Z])/g, " $1")}</span>
                <strong>{value}</strong>
              </article>
            ))}
          </div>
        )}
        <div className="grid">
          <section className="card">
            <h2>Product approval</h2>
            <p>
              Review classification, pricing, media and inventory before a
              product is published on the storefront.
            </p>
            <Link className="primary" to="/products">
              Review products
            </Link>
          </section>
          <section className="card">
            <h2>Refunds and returns</h2>
            <p>
              Refunds and returns are calculated and persisted by the backend.
            </p>
            <Link className="secondary" to="/refunds">
              Open refunds
            </Link>
          </section>
          <section className="card">
            <h2>Integration recovery</h2>
            <p>
              Review failed or in-progress payment and shipping provider events
              before they affect customer orders.
            </p>
            <Link className="secondary" to="/provider-events">
              Open provider events
            </Link>
          </section>
        </div>
      </Async>
    </>
  );
}
interface Product extends EditableProduct {
  createdAt: string;
  approvedAt?: string;
  rejectionReason?: string;
  vendor: { businessName: string; status: string };
}
function Products() {
  const [editing, setEditing] = useState<Product | null | undefined>(undefined);
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["admin-products"],
    queryFn: () => loadRecent<Product>("/admin/products"),
  });
  const list = useListFilter(q.data?.rows, productFilter, q.data?.total);
  const action = useMutation({
    mutationFn: ({
      id,
      type,
      reason,
    }: {
      id: string;
      type: "approve" | "reject" | "publish" | "unpublish";
      reason?: string;
    }) =>
      type === "reject"
        ? api.post(`/admin/products/${id}/reject`, { reason })
        : api.post(`/admin/products/${id}/${type}`),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ["admin-products"] }),
  });
  return (
    <>
      <Head
        title="Products"
        subtitle="Add, edit and publish the products shown on your storefront."
        action={<button className="primary" onClick={() => setEditing(null)}><Plus aria-hidden="true" /> Add product</button>}
      />
      <FilteredList list={list} query={q}>
        <div className="products">
          {list.rows.map((p) => (
            <article className="card" key={p.id}>
              {p.images[0]?.url ? (
                <img src={assetUrl(p.images[0].url)} alt={p.name} />
              ) : (
                <div className="product-image-placeholder" aria-label="No image">
                  <ShoppingBag />
                </div>
              )}
              <div>
                <strong>{p.name}</strong>
                <span>{p.category.name}</span>
                <small>
                  {p.productType.replaceAll("_", " ")} · {money(p.price)} ·
                  Stock {p.inventory?.quantity ?? 0}
                </small>
                {p.rejectionReason && <em>{p.rejectionReason}</em>}
                {p.status === "APPROVED" && <span className="admin-product-verification"><BadgeCheck aria-hidden="true" /><span><strong>Official GYAMI Global product</strong><small>{p.approvedAt ? `Verified ${new Date(p.approvedAt).toLocaleDateString("en-IN")}` : "Administrator approved"}</small></span></span>}
              </div>
              <Status value={p.status} />
              <div className="product-actions">
                <button className="secondary" onClick={() => setEditing(p)}><Pencil aria-hidden="true" /> Edit</button>
                {p.status === "APPROVED" ? (
                  <button className="secondary" onClick={() => action.mutate({ id: p.id, type: "unpublish" })}>Hide from store</button>
                ) : p.status === "PENDING_APPROVAL" ? (
                  <>
                    <button className="danger" onClick={() => { const reason = prompt("Reason for returning this product"); if (reason?.trim()) action.mutate({ id: p.id, type: "reject", reason: reason.trim() }); }}>Reject</button>
                    <button className="primary" onClick={() => action.mutate({ id: p.id, type: "approve" })}><BadgeCheck aria-hidden="true" /> Approve</button>
                  </>
                ) : (
                  <button className="primary" onClick={() => action.mutate({ id: p.id, type: "publish" })}>Publish</button>
                )}
              </div>
            </article>
          ))}
        </div>
        {action.error && <p className="form-error">{action.error.message}</p>}
      </FilteredList>
      {editing !== undefined && <ProductEditor product={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}

interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  imageUrl?: string | null;
  /** Photo of the category's first product, shown until it has its own image. */
  coverImageUrl?: string | null;
  isActive?: boolean;
}
function Categories() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Category | null | undefined>();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [removeImage, setRemoveImage] = useState(false);
  const [validationError, setValidationError] = useState("");
  const q = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => api.get<Category[]>("/admin/categories"),
  });
  const list = useListFilter(q.data, categoryFilter);
  useEffect(() => () => {
    if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
  }, [preview]);
  const save = useMutation({
    mutationFn: async () => {
      const slug = editing?.slug ?? name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const category = editing
        ? await api.patch<Category>(`/admin/categories/${editing.id}`, { name, slug, description })
        : await api.post<Category>("/admin/categories", { name, slug, description });
      if (image) {
        const body = new FormData();
        body.set("file", image);
        return api.postForm<Category>(`/admin/categories/${category.id}/image`, body);
      }
      if (editing && removeImage && editing.imageUrl) {
        return api.delete<Category>(`/admin/categories/${editing.id}/image`);
      }
      return category;
    },
    onSuccess: () => {
      closeEditor();
      void qc.invalidateQueries({ queryKey: ["admin-categories"] });
      void qc.invalidateQueries({ queryKey: ["categories"] });
    },
  });
  const update = useMutation({
    mutationFn: (category: Category) =>
      api.patch(`/admin/categories/${category.id}`, {
        name: category.name,
        slug: category.slug,
        description: category.description,
        isActive: category.isActive === false,
      }),
    onSuccess: () =>
      void qc.invalidateQueries({ queryKey: ["admin-categories"] }),
  });
  function closeEditor() {
    setEditing(undefined);
    setName("");
    setDescription("");
    setImage(undefined);
    setPreview(undefined);
    setRemoveImage(false);
    setValidationError("");
  }
  function openEditor(category: Category | null) {
    setEditing(category);
    setName(category?.name ?? "");
    setDescription(category?.description ?? "");
    setImage(undefined);
    setPreview(assetUrl(category?.imageUrl));
    setRemoveImage(false);
    setValidationError("");
  }
  function chooseImage(file?: File) {
    setValidationError("");
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setValidationError("Choose a JPG, JPEG, PNG or WEBP image.");
      return;
    }
    if (file.size > 5_242_880) {
      setValidationError("Image must not exceed 5 MB.");
      return;
    }
    setImage(file);
    setRemoveImage(false);
    setPreview(URL.createObjectURL(file));
  }
  return (
    <>
      <Head
        title="Categories"
        subtitle="Manage the configurable marketplace catalogue."
        action={
          <button className="primary" onClick={() => openEditor(null)}>
            Create category
          </button>
        }
      />
      <FilteredList list={list} query={q}>
        <Table
          columns={["Image", "Name", "Slug", "Description", "Status", "Actions"]}
          rows={
            list.rows.map((c) => [
              c.imageUrl || c.coverImageUrl ? <img className="category-thumb" src={assetUrl(c.imageUrl || c.coverImageUrl)} alt="" /> : <span className="category-thumb category-thumb--empty"><ImageIcon /></span>,
              c.name,
              c.slug,
              c.description ?? "—",
              <Status value={c.isActive === false ? "INACTIVE" : "ACTIVE"} />,
              <div>
                <button onClick={() => openEditor(c)}><Pencil /> Edit</button>
                <button onClick={() => update.mutate(c)}>{c.isActive === false ? "Activate" : "Deactivate"}</button>
              </div>,
            ])
          }
        />
        {update.error && (
          <p className="form-error">
            {update.error.message}
          </p>
        )}
      </FilteredList>
      {editing !== undefined && (
        <div className="drawer-bg" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !save.isPending) closeEditor(); }}>
          <form className="drawer category-editor" onSubmit={(event) => {
            event.preventDefault();
            const trimmedName = name.trim();
            if (!trimmedName) {
              setValidationError("Category name is required.");
              return;
            }
            const candidateSlug = editing?.slug ?? trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
            const duplicate = q.data?.some((category) =>
              category.id !== editing?.id &&
              (category.slug === candidateSlug || category.name.trim().toLowerCase() === trimmedName.toLowerCase()),
            );
            if (duplicate) {
              setValidationError("A category with this name already exists. Choose a different category name.");
              return;
            }
            setValidationError("");
            save.mutate();
          }}>
            <button className="close" type="button" aria-label="Close" onClick={closeEditor}><X /></button>
            <h2>{editing ? "Edit category" : "Create category"}</h2>
            <p>Add the category details and an optional marketplace image.</p>
            <label>Name<input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} /></label>
            <div className="category-image-field">
              <strong>Category image</strong>
              {preview && !removeImage ? <img className="category-preview" src={preview} alt="Category preview" /> : <div className="category-preview category-preview--empty"><ImageIcon /><span>No image selected</span></div>}
              <div className="form-actions">
                <label className="secondary file-button"><Upload /> {preview && !removeImage ? "Replace image" : "Choose image"}<input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => chooseImage(event.target.files?.[0])} /></label>
                {preview && !removeImage && <button className="secondary danger" type="button" onClick={() => { setImage(undefined); setPreview(undefined); setRemoveImage(true); }}><Trash2 /> Remove</button>}
              </div>
              <small>JPG, JPEG, PNG or WEBP, up to 5 MB. Without an image, the list shows the category's first product photo.</small>
            </div>
            {(validationError || save.error) && <p className="form-error" role="alert">{validationError || save.error?.message}</p>}
            <footer><button className="secondary" type="button" disabled={save.isPending} onClick={closeEditor}>Cancel</button><button className="primary" disabled={save.isPending}>{save.isPending ? (image ? "Optimizing & saving…" : "Saving…") : "Save category"}</button></footer>
          </form>
        </div>
      )}
    </>
  );
}
interface Order {
  id: string;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  payableTotal: string;
  placedAt: string;
  deliveryAddressSnapshot?: Partial<Record<"recipientName" | "mobile" | "line1" | "line2" | "landmark" | "city" | "state" | "pincode", string | null>>;
  payments?: Array<{ status: string }>;
  vendorOrders: Array<{
    id: string;
    vendorOrderNumber: string;
    status: string;
    orderTotal: string;
    vendor: { businessName: string };
    items: Array<{ id: string; productName: string; quantity: number; lineTotal: string; status: string }>;
    shipment?: { status: string; provider?: string; awb?: string };
  }>;
}
function Orders() {
  const [selected, setSelected] = useState<string>();
  const q = useQuery({
    queryKey: ["admin-orders"],
    queryFn: () => loadRecent<Order>("/admin/orders"),
  });
  const list = useListFilter(q.data?.rows, orderFilter, q.data?.total);
  return (
    <>
      <Head
        title="Orders"
        subtitle="Confirm, pack, ship and deliver customer orders."
      />
      <FilteredList list={list} query={q}>
        <div className="orders">
          {list.rows.map((o) => (
            <article className="card" key={o.id}>
              <header>
                <div>
                  <strong>{o.orderNumber}</strong>
                  <span>
                    {new Date(o.placedAt).toLocaleString("en-IN")} ·{" "}
                    {o.paymentMethod}
                  </span>
                </div>
                <div>
                  <strong>{money(o.payableTotal)}</strong>
                  <Status value={o.status} />
                  <button onClick={() => setSelected(o.id)}>View details</button>
                </div>
              </header>
              {o.vendorOrders.map((v) => (
                <div className="vendor-order" key={v.id}>
                  <span>
                    <strong>Fulfilment {v.vendorOrderNumber}</strong>
                    <small>{v.items.length} items</small>
                  </span>
                  <span>{money(v.orderTotal)}</span>
                  <Status value={v.status} />
                  <span>
                    {v.shipment ? (
                      <>
                        <Truck /> {v.shipment.awb ?? v.shipment.status}
                      </>
                    ) : (
                      "No shipment"
                    )}
                  </span>
                  <FulfilmentActions id={v.id} status={v.status} shipment={v.shipment} onBooked={() => list.keep(o.id)} />
                </div>
              ))}
            </article>
          ))}
        </div>
      </FilteredList>
      {selected && (
        <OrderDrawer id={selected} close={() => setSelected(undefined)} />
      )}
    </>
  );
}
function OrderDrawer({ id, close }: { id: string; close: () => void }) {
  const q = useQuery({
    queryKey: ["admin-order", id],
    queryFn: () => api.get<Order>(`/admin/orders/${id}`),
  });
  return (
    <div className="drawer-bg">
      <aside className="drawer">
        <button className="close" onClick={close} aria-label="Close order details">
          <X />
        </button>
        <Async query={q}>
          {q.data && (
            <>
              <small>MASTER ORDER</small>
              <h2>{q.data.orderNumber}</h2>
              <Status value={q.data.status} />
              <p>
                {new Date(q.data.placedAt).toLocaleString("en-IN")} ·{" "}
                {q.data.paymentMethod} · {money(q.data.payableTotal)}
              </p>
              {q.data.payments?.[0] && <p>Payment: <Status value={q.data.payments[0].status} /></p>}
              <h3>Deliver to</h3>
              <DeliveryAddress address={q.data.deliveryAddressSnapshot} />
              <h3>Fulfilment</h3>
              {q.data.vendorOrders.map((vendorOrder) => (
                <section className="card" key={vendorOrder.id}>
                  <strong>Fulfilment</strong>
                  <p>
                    {vendorOrder.vendorOrderNumber} · {money(vendorOrder.orderTotal)}
                  </p>
                  <Status value={vendorOrder.status} />
                  <ul className="order-items">
                    {vendorOrder.items.map((item) => (
                      <li key={item.id}>
                        <span><strong>{item.quantity} × {item.productName}</strong>{item.status !== vendorOrder.status && <Status value={item.status} />}</span>
                        <span>{money(item.lineTotal)}</span>
                      </li>
                    ))}
                  </ul>
                  <small>
                    {vendorOrder.shipment
                      ? `Shipment ${vendorOrder.shipment.awb ?? vendorOrder.shipment.status}`
                      : "Shipment not created"}
                  </small>
                </section>
              ))}
            </>
          )}
        </Async>
      </aside>
    </div>
  );
}
function DeliveryAddress({ address }: { address: Order["deliveryAddressSnapshot"] }) {
  if (!address) return <p>No address was saved with this order.</p>;
  const street = [address.line1, address.line2, address.landmark].filter(Boolean).join(", ");
  const place = [address.city, address.state, address.pincode].filter(Boolean).join(", ");
  return (
    <section className="card">
      <strong>{address.recipientName}</strong>
      {address.mobile && <p><a href={`tel:${address.mobile}`}>{address.mobile}</a></p>}
      <p>{street}<br />{place}</p>
    </section>
  );
}
const resourceConfig = {
  customers: [
    "Customers",
    "/admin/customers",
    ["name", "email", "mobile", "status", "orders", "createdAt"],
  ],
  payments: [
    "Payments",
    "/admin/payments",
    ["order", "method", "amount", "status", "providerOrderId", "createdAt"],
  ],
  shipments: [
    "Shipments",
    "/admin/shipments",
    ["order", "provider", "awb", "status", "estimatedDelivery", "createdAt"],
  ],
  replacements: [
    "Replacements",
    "/admin/replacements",
    ["order", "product", "reason", "status", "trackingReference", "createdAt"],
  ],
  notifications: [
    "Notification events",
    "/admin/notifications",
    [
      "recipient",
      "channel",
      "templateKey",
      "status",
      "providerReference",
      "failureReason",
      "sentAt",
      "createdAt",
    ],
  ],
  providerEvents: [
    "Provider webhook events",
    "/admin/provider-events",
    [
      "provider",
      "eventType",
      "processingAttempts",
      "failureReason",
      "processedAt",
      "processingAt",
      "createdAt",
    ],
  ],
  audit: [
    "Audit logs",
    "/admin/audit-logs",
    ["action", "entityType", "entityId", "createdAt"],
  ],
} as const;
function Resource({ kind }: { kind: keyof typeof resourceConfig }) {
  const [title, path, fields] = resourceConfig[kind];
  const isShipments = kind === "shipments";
  const q = useQuery({
    queryKey: [kind],
    queryFn: () => loadRecent<Record<string, unknown>>(path),
  });
  const list = useListFilter(q.data?.rows, resourceFilters[kind], q.data?.total);
  const isRetryableResource = kind === "notifications" || kind === "providerEvents";
  const retryDelivery = useMutation({
    mutationFn: (id: string) => api.post(`${path}/${id}/retry`, {}),
    onSuccess: () => void q.refetch(),
  });
  const valueFor = (row: Record<string, unknown>, field: string) => {
    if (field === "recipient") {
      const user = row.user as {
        email?: string;
        mobile?: string;
        customerProfile?: { firstName?: string; lastName?: string };
      } | undefined;
      const customerName = [
        user?.customerProfile?.firstName,
        user?.customerProfile?.lastName,
      ]
        .filter(Boolean)
        .join(" ");
      return (
        customerName ||
        user?.email ||
        user?.mobile ||
        "—"
      );
    }
    if (field === "order") {
      const paths = ["masterOrder", "vendorOrder.masterOrder", "orderItem.vendorOrder.masterOrder"];
      return safeText(paths.map((order) => read(row, `${order}.orderNumber`)).find(Boolean));
    }
    if (field === "product") return safeText(read(row, "orderItem.productName"));
    return formatCell(field, row[field]);
  };
  return (
    <>
      <Head
        title={title}
        subtitle={isShipments
          ? "Track shipments created after orders are packed."
          : "Authoritative records returned by the marketplace backend."}
      />
      <FilteredList
        list={list}
        query={q}
        emptyTitle={isShipments ? "No shipments have been created yet" : undefined}
        emptyMessage={isShipments
          ? "The order is still confirmed. It must be marked processing, then packed, and a shipment created before it appears here."
          : undefined}
        emptyAction={isShipments ? <Link className="secondary" to="/orders">Review orders</Link> : undefined}
      >
        <Table
          columns={[
            ...fields.map((f) => f.replace(/([A-Z])/g, " $1")),
            ...(isRetryableResource ? ["Action"] : []),
          ]}
          rows={
            list.rows.map((row) =>
              [
                ...fields.map((field) => valueFor(row, field)),
                ...(isRetryableResource
                  ? [
                      (kind === "notifications"
                        ? row.channel === "WHATSAPP" && row.status === "FAILED"
                        : Boolean(row.retryable)) ? (
                        <button
                          type="button"
                          className="secondary compact-action"
                          disabled={retryDelivery.isPending}
                          onClick={() => retryDelivery.mutate(String(row.id))}
                        >
                          {retryDelivery.isPending ? "Retrying…" : "Retry processing"}
                        </button>
                      ) : (
                        "—"
                      ),
                    ]
                  : []),
              ],
            )
          }
        />
        {retryDelivery.error && <p className="form-error">{retryDelivery.error.message}</p>}
      </FilteredList>
    </>
  );
}
/** The steps the API accepts next for each return status. */
const NEXT_RETURN_STEPS: Record<string, string[] | undefined> = {
  REQUESTED: ["APPROVED", "REJECTED"],
  APPROVED: ["PICKUP_SCHEDULED"],
  PICKUP_SCHEDULED: ["RECEIVED"],
  RECEIVED: ["RESOLVED"],
};
function Returns() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["returns"],
    queryFn: () => api.get<Record<string, unknown>[]>("/admin/returns"),
  });
  const list = useListFilter(q.data, returnFilter);
  const action = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.post(`/admin/returns/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["returns"] }),
  });
  return (
    <>
      <Head
        title="Return requests"
        subtitle="Seven-day eligibility and refund/replacement decisions remain backend-authoritative."
      />
      <FilteredList list={list} query={q}>
        <Table
          columns={["Order", "Product", "Reason", "Resolution", "Status", "Requested", "Action"]}
          rows={
            list.rows.map((r) => {
              const item = r.orderItem as { productName?: string; vendorOrder?: { vendorOrderNumber?: string } } | undefined;
              const steps = NEXT_RETURN_STEPS[String(r.status)];
              return [
              item?.vendorOrder?.vendorOrderNumber ?? "—",
              item?.productName ?? "—",
              String(r.reason),
              String(r.resolution),
              <Status value={String(r.status)} />,
              formatCell("date", r.requestedAt),
              steps ? (
                <select
                  aria-label="Update return status"
                  value=""
                  disabled={action.isPending}
                  onChange={(e) =>
                    action.mutate({ id: String(r.id), status: e.target.value })
                  }
                >
                  <option value="">Update…</option>
                  {steps.map((s) => (
                    <option key={s} value={s}>{s.replaceAll("_", " ")}</option>
                  ))}
                </select>
              ) : "Finished",
              ];
            })
          }
        />
        {action.error && <p className="form-error">{action.error.message}</p>}
      </FilteredList>
    </>
  );
}
function Reviews() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["reviews"],
    queryFn: () => api.get<Record<string, unknown>[]>("/admin/reviews"),
  });
  const list = useListFilter(q.data, reviewFilter);
  const action = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.post(`/admin/reviews/${id}/moderate`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["reviews"] }),
  });
  return (
    <>
      <Head
        title="Review moderation"
        subtitle="Publish or reject customer reviews through audited backend permissions."
      />
      <FilteredList list={list} query={q}>
        <Table
          columns={["Product", "Customer", "Rating", "Comment", "Status", "Created", "Moderation"]}
          rows={
            list.rows.map((r) => [
              safeText(read(r, "product.name")),
              [read(r, "customer.firstName"), read(r, "customer.lastName")].filter(Boolean).join(" ") || "—",
              `${safeText(r.rating)}/5`,
              String(r.comment),
              <Status value={String(r.status)} />,
              formatCell("date", r.createdAt),
              <div>
                <button
                  onClick={() =>
                    action.mutate({ id: String(r.id), status: "PUBLISHED" })
                  }
                >
                  Publish
                </button>
                <button
                  className="danger"
                  onClick={() =>
                    action.mutate({ id: String(r.id), status: "REJECTED" })
                  }
                >
                  Reject
                </button>
              </div>,
            ])
          }
        />
      </FilteredList>
    </>
  );
}
function Complaints() {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string>();
  const q = useQuery({
    queryKey: ["complaints"],
    queryFn: () => api.get<Record<string, unknown>[]>("/complaints/admin/all"),
  });
  const list = useListFilter(q.data, complaintFilter);
  const action = useMutation({
    mutationFn: ({ path, body }: { path: string; body: unknown }) =>
      api.post(path, body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["complaints"] }),
  });
  const complaint = q.data?.find((item) => item.id === selected);
  return (
    <>
      <Head
        title="Complaints"
        subtitle="Customer, order and shipment complaint visibility."
      />
      <FilteredList list={list} query={q}>
        <Table
          columns={[
            "Reference",
            "Category",
            "Subject",
            "Status",
            "Created",
            "Action",
          ]}
          rows={
            list.rows.map((r) => [
              String(r.referenceNumber),
              String(r.category),
              String(r.subject),
              <Status value={String(r.status)} />,
              formatCell("date", r.createdAt),
              <button onClick={() => setSelected(String(r.id))}>Manage</button>,
            ])
          }
        />
      </FilteredList>
      {complaint && (
        <div className="drawer-bg">
          <aside className="drawer">
            <button className="close" onClick={() => setSelected(undefined)}>
              <X />
            </button>
            <small>COMPLAINT {safeText(complaint.referenceNumber)}</small>
            <h2>{safeText(complaint.subject)}</h2>
            <Status value={safeText(complaint.status)} />
            <p>{safeText(complaint.description)}</p>
            <h3>Conversation</h3>
            {Array.isArray(complaint.messages) && complaint.messages.length ? (
              complaint.messages.map((message: Record<string, unknown>) => (
                <div className="history" key={safeText(message.id)}>
                  <Status value={safeText(message.authorRole)} />
                  <span>{safeText(message.message)}</span>
                  <time>{formatCell("date", message.createdAt)}</time>
                </div>
              ))
            ) : (
              <p className="muted">No replies yet.</p>
            )}
            {action.error && <p className="form-error">{action.error.message}</p>}
            <footer>
              <button
                onClick={() => {
                  const message = prompt("Reply to this complaint");
                  if (message)
                    action.mutate({
                      path: `/complaints/${safeText(complaint.id)}/staff-messages`,
                      body: { message },
                    });
                }}
              >
                Reply
              </button>
              <select
                value=""
                aria-label="Update complaint status"
                onChange={(event) => {
                  const status = event.target.value;
                  if (!status) return;
                  const resolution =
                    status === "RESOLVED" || status === "CLOSED"
                      ? prompt("Resolution")
                      : undefined;
                  if ((status === "RESOLVED" || status === "CLOSED") && !resolution)
                    return;
                  action.mutate({
                    path: `/complaints/${safeText(complaint.id)}/status`,
                    body: { status, resolution },
                  });
                }}
              >
                <option value="">Update status…</option>
                {["ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"].map(
                  (status) => (
                    <option key={status}>{status}</option>
                  ),
                )}
              </select>
            </footer>
          </aside>
        </div>
      )}
    </>
  );
}
function Refunds() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["refunds"],
    queryFn: () => api.get<Record<string, unknown>[]>("/admin/refunds"),
  });
  const list = useListFilter(q.data, refundFilter);
  const action = useMutation({
    mutationFn: ({
      id,
      type,
      providerReference,
    }: {
      id: string;
      type: "process" | "complete";
      providerReference?: string;
    }) => {
      if (type === "process") return api.post(`/admin/refunds/${id}/process`);
      return api.post(`/admin/refunds/${id}/complete-bank-transfer`, {
        providerReference,
      });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["refunds"] }),
  });
  return (
    <>
      <Head
        title="Refunds"
        subtitle="Partial prepaid and COD refund records with provider status."
      />
      <FilteredList list={list} query={q}>
        <Table
          columns={[
            "Order",
            "Method",
            "Amount",
            "Reason",
            "Status",
            "Created",
            "Action",
          ]}
          rows={
            list.rows.map((r) => [
              (r.masterOrder as { orderNumber?: string } | undefined)?.orderNumber ?? "—",
              String(r.method),
              money(r.amount),
              String(r.reason),
              <Status value={String(r.status)} />,
              formatCell("date", r.createdAt),
              <div>
                <button
                  onClick={() =>
                    action.mutate({ id: String(r.id), type: "process" })
                  }
                >
                  Process
                </button>
                {r.method === "BANK_TRANSFER" && r.status === "PROCESSING" && (
                  <button
                    onClick={() => {
                      const providerReference = prompt("Bank transfer reference");
                      if (providerReference?.trim())
                        action.mutate({
                          id: String(r.id),
                          type: "complete",
                          providerReference: providerReference.trim(),
                        });
                    }}
                  >
                    Complete transfer
                  </button>
                )}
              </div>,
            ])
          }
        />
        {action.error && <p className="form-error">{action.error.message}</p>}
      </FilteredList>
    </>
  );
}
function Reports() {
  const q = useQuery({
    queryKey: ["reports"],
    queryFn: () =>
      api.get<
        Record<string, { _sum: Record<string, unknown>; _count: number }>
      >("/admin/reports"),
  });
  return (
    <>
      <Head
        title="Reports"
        subtitle="Current backend aggregates for orders and refunds."
      />
      <Async query={q}>
        {q.data && (
          <div className="metrics">
            {Object.entries(q.data).filter(([key]) => !hiddenVendorMetrics.has(key)).map(([key, value]) => (
              <article key={key}>
                <span>{key}</span>
                <strong>{value._count} records</strong>
                <small>{money(Object.values(value._sum)[0])}</small>
              </article>
            ))}
          </div>
        )}
      </Async>
    </>
  );
}
function System() {
  const client = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>({});
  const q = useQuery({
    queryKey: ["integration-settings"],
    queryFn: () => api.get<IntegrationSetting[]>("/admin/integration-settings"),
  });
  const save = useMutation({
    mutationFn: (body: Record<string, string>) =>
      api.patch<IntegrationSetting[]>("/admin/integration-settings", body),
    onSuccess: (data) => {
      client.setQueryData(["integration-settings"], data);
      setValues({});
    },
  });
  const remove = useMutation({
    mutationFn: (key: string) =>
      api.delete<IntegrationSetting[]>(
        `/admin/integration-settings/${encodeURIComponent(key)}`,
      ),
    onSuccess: (data) => client.setQueryData(["integration-settings"], data),
  });
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const changed = Object.fromEntries(
      Object.entries(values).filter(([, value]) => value.trim()),
    );
    if (Object.keys(changed).length) save.mutate(changed);
  };
  return (
    <>
      <Head
        title="System configuration"
        subtitle="Securely configure external services without editing server environment files."
      />
      <Async query={q}>
        {q.data && (
          <form className="integration-settings" onSubmit={submit} autoComplete="off">
            <section className="security-note">
              <ShieldCheck />
              <div>
                <strong>Encrypted credential storage</strong>
                <p>
                  Existing values are never sent back to the browser. Enter only
                  values you want to add or replace; blank fields remain unchanged.
                </p>
              </div>
            </section>
            {(["RAZORPAY", "SHIPROCKET", "INTERAKT", "MSG91", "BREVO"] as const).map(
              (provider) => {
                const settings = q.data.filter(
                  (setting) => setting.provider === provider,
                );
                const requiredSettings = settings.filter((setting) => setting.required !== false);
                const ready = requiredSettings.length > 0 && requiredSettings.every((setting) => setting.configured);
                return (
                  <section className="card integration-card" key={provider}>
                    <div className="integration-heading">
                      <div>
                        <small>EXTERNAL INTEGRATION</small>
                        <h2>{provider[0] + provider.slice(1).toLowerCase()}</h2>
                      </div>
                      <Status value={ready ? "CONFIGURED" : "INCOMPLETE"} />
                    </div>
                    <div className="credential-grid">
                      {settings.map((setting) => (
                        <label key={setting.key}>
                          <span>{setting.label}</span>
                          <input
                            type={setting.secret ? "password" : setting.key.endsWith("EMAIL") ? "email" : "text"}
                            value={values[setting.key] ?? ""}
                            placeholder={setting.configured ? setting.maskedValue ?? "Configured" : "Not configured"}
                            autoComplete="new-password"
                            onChange={(event) =>
                              setValues((current) => ({
                                ...current,
                                [setting.key]: event.target.value,
                              }))
                            }
                          />
                          <small>
                            {setting.configured
                              ? `Stored via ${setting.source.toLowerCase()}`
                              : setting.required === false ? "Optional" : "Required"}
                            {setting.updatedAt
                              ? ` · Updated ${new Date(setting.updatedAt).toLocaleString("en-IN")}`
                              : ""}
                          </small>
                          {setting.source === "DATABASE" && (
                            <button
                              type="button"
                              className="danger-link"
                              disabled={remove.isPending}
                              onClick={() => {
                                if (window.confirm(`Remove the stored ${setting.label}?`)) {
                                  remove.mutate(setting.key);
                                }
                              }}
                            >
                              Remove stored value
                            </button>
                          )}
                        </label>
                      ))}
                    </div>
                  </section>
                );
              },
            )}
            {(save.error || remove.error) && (
              <p className="form-error">{(save.error ?? remove.error)?.message}</p>
            )}
            <div className="configuration-actions">
              <span>Changes take effect for new provider requests immediately.</span>
              <button
                className="primary"
                disabled={save.isPending || !Object.values(values).some((value) => value.trim())}
              >
                {save.isPending ? "Saving securely…" : "Save configuration"}
              </button>
            </div>
          </form>
        )}
      </Async>
    </>
  );
}

interface IntegrationSetting {
  key: string;
  provider: "RAZORPAY" | "SHIPROCKET" | "INTERAKT" | "MSG91" | "BREVO";
  label: string;
  secret: boolean;
  required?: boolean;
  configured: boolean;
  source: "DATABASE" | "ENVIRONMENT" | "NONE";
  maskedValue: string | null;
  updatedAt: string | null;
}
function Table({
  columns,
  rows,
}: {
  columns: readonly string[];
  rows: React.ReactNode[][];
}) {
  return (
    <div className="table">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {row.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function formatCell(field: string, value: unknown): React.ReactNode {
  if (value === null || value === undefined) return "—";
  if (field.toLowerCase().includes("amount") || field === "balanceAfter")
    return money(value);
  if (field.toLowerCase().includes("status"))
    return <Status value={safeText(value)} />;
  if (field.toLowerCase().includes("date") || field.endsWith("At")) {
    const date = new Date(safeText(value));
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN");
  }
  return typeof value === "object" ? JSON.stringify(value) : safeText(value);
}
function safeText(value: unknown, fallback = "—"): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return `${value}`;
  return fallback;
}
export function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<Protected />}>
        <Route element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="customers" element={<Resource kind="customers" />} />
          <Route path="products" element={<Products />} />
          <Route path="categories" element={<Categories />} />
          <Route path="homepage" element={<HomeHeroSlides />} />
          <Route path="orders" element={<Orders />} />
          <Route path="payments" element={<Resource kind="payments" />} />
          <Route path="shipments" element={<Resource kind="shipments" />} />
          <Route path="refunds" element={<Refunds />} />
          <Route path="returns" element={<Returns />} />
          <Route
            path="replacements"
            element={<Resource kind="replacements" />}
          />
          <Route path="reviews" element={<Reviews />} />
          <Route path="complaints" element={<Complaints />} />
          <Route
            path="notifications"
            element={<Resource kind="notifications" />}
          />
          <Route path="provider-events" element={<Resource kind="providerEvents" />} />
          <Route path="reports" element={<Reports />} />
          <Route path="export" element={<ExportCenter />} />
          <Route path="audit" element={<Resource kind="audit" />} />
          <Route path="settings" element={<System />} />
          <Route path="account" element={<AccountPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
