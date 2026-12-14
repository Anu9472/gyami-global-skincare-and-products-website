import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, assetUrl } from "./api";

/** The product fields an administrator edits. Mirrors the API's product record. */
export interface EditableProduct {
  id: string;
  name: string;
  status: string;
  productType: string;
  price: string;
  mrp?: string | null;
  gstRate?: string | null;
  weightGrams?: number | null;
  description?: string | null;
  ingredients?: string | null;
  categoryId?: string | null;
  category: { id?: string; name: string };
  inventory?: { quantity: number; reserved: number };
  images: Array<{ url: string }>;
}

interface CategoryOption {
  id: string;
  name: string;
  isActive?: boolean;
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 5_242_880;

const text = (value: string | number | null | undefined) => (value === null || value === undefined ? "" : String(value));

/**
 * Drawer form for adding a new product or editing an existing one.
 * Saving runs up to three steps: save the details, upload new photos,
 * then publish or unpublish on the storefront.
 */
export function ProductEditor({
  product,
  onClose,
}: {
  product: EditableProduct | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const categories = useQuery({
    queryKey: ["admin-categories"],
    queryFn: () => api.get<CategoryOption[]>("/admin/categories"),
  });
  const [form, setForm] = useState({
    name: text(product?.name),
    categoryId: text(product?.categoryId ?? product?.category.id),
    productType: product?.productType ?? "VALUE_ADDED",
    description: text(product?.description),
    price: text(product?.price),
    mrp: text(product?.mrp),
    gstRate: text(product?.gstRate ?? "18"),
    weightGrams: text(product?.weightGrams ?? "100"),
    stock: text(product?.inventory?.quantity ?? "0"),
    ingredients: text(product?.ingredients),
  });
  const [publish, setPublish] = useState(product ? product.status === "APPROVED" : true);
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>(
    product?.images.map((image) => assetUrl(image.url) ?? image.url) ?? [],
  );
  const [error, setError] = useState("");

  const set = (key: keyof typeof form) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

  const save = useMutation({
    mutationFn: async () => {
      const details = {
        name: form.name.trim(),
        categoryId: form.categoryId,
        productType: form.productType,
        description: form.description.trim(),
        price: Number(form.price),
        mrp: form.mrp ? Number(form.mrp) : undefined,
        gstRate: Number(form.gstRate),
        weightGrams: Number(form.weightGrams),
        stock: Number(form.stock),
        ingredients: form.ingredients.trim() || undefined,
      };
      const saved = product
        ? await api.patch<EditableProduct>(`/admin/products/${product.id}`, details)
        : await api.post<EditableProduct>("/admin/products", details);
      if (files.length) {
        const body = new FormData();
        files.forEach((file) => body.append("images", file));
        await api.postForm(`/admin/products/${saved.id}/images`, body);
      }
      const isLive = saved.status === "APPROVED";
      if (publish && !isLive) await api.post(`/admin/products/${saved.id}/publish`);
      if (!publish && isLive) await api.post(`/admin/products/${saved.id}/unpublish`);
      return saved;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["admin-products"] });
      await qc.invalidateQueries({ queryKey: ["admin-dashboard"] });
      onClose();
    },
    onError: (failure) => setError(failure.message),
  });

  function chooseImages(list: FileList | null) {
    setError("");
    const chosen = Array.from(list ?? []);
    if (!chosen.length) return;
    if (chosen.length > 10) return setError("Choose up to 10 photos.");
    const bad = chosen.find((file) => !IMAGE_TYPES.includes(file.type));
    if (bad) return setError(`${bad.name} is not a JPG, PNG or WEBP image.`);
    const large = chosen.find((file) => file.size > MAX_IMAGE_BYTES);
    if (large) return setError(`${large.name} is larger than 5 MB.`);
    setFiles(chosen);
    setPreviews(chosen.map((file) => URL.createObjectURL(file)));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const price = Number(form.price);
    if (!form.name.trim()) return setError("Product name is required.");
    if (!form.categoryId) return setError("Choose a category.");
    if (!form.description.trim()) return setError("Add a short description.");
    if (!(price > 0)) return setError("Enter a selling price above 0.");
    if (form.mrp && Number(form.mrp) < price) return setError("MRP cannot be lower than the selling price.");
    if (!(Number(form.weightGrams) > 0)) return setError("Enter the net weight or volume.");
    if (!(Number(form.stock) >= 0)) return setError("Stock cannot be negative.");
    if (publish && !previews.length) return setError("Add at least one photo to publish this product.");
    setError("");
    save.mutate();
  }

  const discount =
    Number(form.mrp) > Number(form.price) && Number(form.price) > 0
      ? Math.round((1 - Number(form.price) / Number(form.mrp)) * 100)
      : 0;

  return (
    <div className="drawer-bg" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !save.isPending) onClose(); }}>
      <form className="drawer product-editor" onSubmit={submit} noValidate>
        <button className="close" type="button" aria-label="Close" onClick={onClose}><X /></button>
        <h2>{product ? "Edit product" : "Add product"}</h2>
        <p>Products you publish here appear on the GYAMI storefront straight away.</p>

        <label>Product name<input required maxLength={180} value={form.name} onChange={(event) => set("name")(event.target.value)} placeholder="e.g. Rose Water Face Toner" /></label>
        <div className="product-editor__row">
          <label>Category
            <select required value={form.categoryId} onChange={(event) => set("categoryId")(event.target.value)}>
              <option value="">Choose a category</option>
              {categories.data?.filter((category) => category.isActive !== false || category.id === form.categoryId).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>Product type
            <select value={form.productType} onChange={(event) => set("productType")(event.target.value)}>
              <option value="VALUE_ADDED">Finished product</option>
              <option value="RAW_COMMODITY">Raw commodity</option>
            </select>
          </label>
        </div>
        <label>Description<textarea required rows={4} maxLength={5000} value={form.description} onChange={(event) => set("description")(event.target.value)} placeholder="What it does, who it's for and how to use it" /></label>

        <div className="product-editor__row product-editor__row--3">
          <label>Selling price (₹)<input inputMode="decimal" value={form.price} onChange={(event) => set("price")(event.target.value)} placeholder="199" /></label>
          <label>MRP (₹)<input inputMode="decimal" value={form.mrp} onChange={(event) => set("mrp")(event.target.value)} placeholder="249" /></label>
          <label>GST (%)<input inputMode="decimal" value={form.gstRate} onChange={(event) => set("gstRate")(event.target.value)} /></label>
        </div>
        {discount > 0 && <small className="product-editor__hint">Shoppers will see {discount}% off.</small>}
        <div className="product-editor__row">
          <label>Net weight / volume (g or ml)<input inputMode="numeric" value={form.weightGrams} onChange={(event) => set("weightGrams")(event.target.value)} /></label>
          <label>Stock (units)<input inputMode="numeric" value={form.stock} onChange={(event) => set("stock")(event.target.value)} /></label>
        </div>
        <label>Ingredients<textarea rows={2} value={form.ingredients} onChange={(event) => set("ingredients")(event.target.value)} placeholder="Activated charcoal, neem extract, aloe vera…" /></label>

        <div className="product-editor__photos">
          <span>Photos</span>
          <div>
            {previews.length ? previews.map((src) => <img key={src} src={src} alt="" />) : <span className="product-editor__empty"><ImageIcon /> No photos yet</span>}
          </div>
          <label className="secondary product-editor__upload">
            {previews.length ? "Replace photos" : "Upload photos"}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => chooseImages(event.target.files)} />
          </label>
          <small>JPG, PNG or WEBP, up to 5 MB each. The first photo is the main one.</small>
        </div>

        <label className="product-editor__publish"><input type="checkbox" checked={publish} onChange={(event) => setPublish(event.target.checked)} /> Show on the storefront</label>

        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="product-editor__actions">
          <button className="secondary" type="button" onClick={onClose} disabled={save.isPending}>Cancel</button>
          <button className="primary" disabled={save.isPending}>{save.isPending ? "Saving…" : product ? "Save changes" : "Add product"}</button>
        </div>
      </form>
    </div>
  );
}
