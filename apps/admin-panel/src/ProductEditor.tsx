import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ImageIcon, Star, Trash2, X } from "lucide-react";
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
  images: Array<{ id?: string; url: string }>;
}

/** One photo in the editor: either already saved on the product, or newly chosen. */
type Photo =
  | { kind: "keep"; key: string; id: string; src: string }
  | { kind: "new"; key: string; file: File; src: string };

const MAX_PHOTOS = 10;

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
  const initialPhotos: Photo[] =
    product?.images.map((image, index) => ({
      kind: "keep" as const,
      key: image.id ?? `saved-${index}`,
      id: image.id ?? "",
      src: assetUrl(image.url) ?? image.url,
    })) ?? [];
  const [photos, setPhotos] = useState<Photo[]>(initialPhotos);
  const photosChanged =
    photos.length !== initialPhotos.length || photos.some((photo, index) => photo.key !== initialPhotos[index]?.key);
  // Older records without photo ids can only be replaced as a whole.
  const canKeep = initialPhotos.every((photo) => photo.kind === "keep" && photo.id);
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
      if (photosChanged && photos.length) {
        const body = new FormData();
        const uploads = photos.filter((photo): photo is Extract<Photo, { kind: "new" }> => photo.kind === "new");
        uploads.forEach((photo) => body.append("images", photo.file));
        if (canKeep) {
          const layout = photos.map((photo) =>
            photo.kind === "keep" ? `keep:${photo.id}` : `new:${uploads.indexOf(photo)}`,
          );
          body.append("layout", JSON.stringify(layout));
        }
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

  function addImages(list: FileList | null) {
    setError("");
    const chosen = Array.from(list ?? []);
    if (!chosen.length) return;
    if (photos.length + chosen.length > MAX_PHOTOS) return setError(`A product can have up to ${MAX_PHOTOS} photos.`);
    const bad = chosen.find((file) => !IMAGE_TYPES.includes(file.type));
    if (bad) return setError(`${bad.name} is not a JPG, PNG or WEBP image.`);
    const large = chosen.find((file) => file.size > MAX_IMAGE_BYTES);
    if (large) return setError(`${large.name} is larger than 5 MB.`);
    const added = chosen.map((file, index) => ({
      kind: "new" as const,
      key: `new-${Date.now()}-${index}`,
      file,
      src: URL.createObjectURL(file),
    }));
    // Without photo ids the saved photos cannot be kept next to new ones.
    setPhotos((current) => (canKeep ? [...current, ...added] : added));
  }

  function movePhoto(from: number, to: number) {
    setPhotos((current) => {
      if (to < 0 || to >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved as Photo);
      return next;
    });
  }

  const removePhoto = (index: number) => setPhotos((current) => current.filter((_, at) => at !== index));
  const [dragging, setDragging] = useState<number | null>(null);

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
    if (publish && !photos.length) return setError("Add at least one photo to publish this product.");
    if (product && photosChanged && !photos.length) return setError("Keep at least one photo, or add a new one.");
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
          <span>Photos <small>({photos.length}/{MAX_PHOTOS})</small></span>
          {photos.length ? (
            <ol className="photo-grid" aria-label="Product photos, in gallery order">
              {photos.map((photo, index) => (
                <li
                  key={photo.key}
                  className={`photo-tile${index === 0 ? " is-main" : ""}${dragging === index ? " is-dragging" : ""}`}
                  draggable
                  onDragStart={() => setDragging(index)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    if (dragging !== null) movePhoto(dragging, index);
                    setDragging(null);
                  }}
                  onDragEnd={() => setDragging(null)}
                >
                  <img src={photo.src} alt={`Photo ${index + 1}`} />
                  {index === 0 && <em className="photo-tile__badge">Main</em>}
                  {photo.kind === "new" && <em className="photo-tile__badge photo-tile__badge--new">New</em>}
                  <div className="photo-tile__tools">
                    <button type="button" title="Move left" aria-label={`Move photo ${index + 1} left`} disabled={index === 0} onClick={() => movePhoto(index, index - 1)}><ArrowLeft /></button>
                    <button type="button" title="Make main photo" aria-label={`Make photo ${index + 1} the main photo`} disabled={index === 0} onClick={() => movePhoto(index, 0)}><Star /></button>
                    <button type="button" title="Move right" aria-label={`Move photo ${index + 1} right`} disabled={index === photos.length - 1} onClick={() => movePhoto(index, index + 1)}><ArrowRight /></button>
                    <button type="button" title="Remove" aria-label={`Remove photo ${index + 1}`} onClick={() => removePhoto(index)}><Trash2 /></button>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <span className="product-editor__empty"><ImageIcon /> No photos yet</span>
          )}
          <label className="secondary product-editor__upload" aria-disabled={photos.length >= MAX_PHOTOS}>
            Add photos
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={photos.length >= MAX_PHOTOS} onChange={(event) => { addImages(event.target.files); event.target.value = ""; }} />
          </label>
          <small>JPG, PNG or WEBP, up to 5 MB each, up to {MAX_PHOTOS} photos. The first photo is the main one: drag photos or use the arrows to reorder, and the star to make one the main photo.</small>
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
