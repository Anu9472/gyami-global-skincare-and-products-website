import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "./api";

/** The next fulfilment step for each order status, as the API allows it. */
const NEXT_STEP: Record<string, { status: string; label: string } | undefined> = {
  PENDING: { status: "CONFIRMED", label: "Confirm order" },
  CONFIRMED: { status: "PROCESSING", label: "Start processing" },
  PROCESSING: { status: "PACKED", label: "Mark packed" },
  PACKED: { status: "SHIPPED", label: "Ship" },
  SHIPPED: { status: "DELIVERED", label: "Mark delivered" },
};
const CANCELLABLE = ["PENDING", "CONFIRMED", "PROCESSING"];

/** Pack, ship (with courier and tracking number), deliver or cancel one fulfilment. */
export function FulfilmentActions({ id, status }: { id: string; status: string }) {
  const qc = useQueryClient();
  const [shipping, setShipping] = useState(false);
  const [courier, setCourier] = useState("");
  const [awb, setAwb] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const update = useMutation({
    mutationFn: (body: Record<string, string | undefined>) => api.patch(`/admin/vendor-orders/${id}/status`, body),
    onSuccess: async () => {
      setShipping(false);
      await Promise.all(["admin-orders", "admin-order", "admin-shipments", "admin-dashboard"].map((key) => qc.invalidateQueries({ queryKey: [key] })));
    },
  });
  const next = NEXT_STEP[status];
  if (!next && !CANCELLABLE.includes(status)) return null;

  if (shipping)
    return (
      <form
        className="ship-form"
        onSubmit={(event) => {
          event.preventDefault();
          update.mutate({ status: "SHIPPED", courier: courier.trim() || undefined, awb: awb.trim(), trackingUrl: trackingUrl.trim() || undefined });
        }}
      >
        <input aria-label="Courier" placeholder="Courier (e.g. Delhivery)" value={courier} onChange={(event) => setCourier(event.target.value)} />
        <input aria-label="Tracking number" placeholder="Tracking number" required value={awb} onChange={(event) => setAwb(event.target.value)} />
        <input aria-label="Tracking link" placeholder="Tracking link (optional)" type="url" value={trackingUrl} onChange={(event) => setTrackingUrl(event.target.value)} />
        <button className="primary" disabled={update.isPending || !awb.trim()}>{update.isPending ? "Saving…" : "Mark shipped"}</button>
        <button type="button" className="secondary" onClick={() => setShipping(false)}>Cancel</button>
        {update.error && <small className="form-error">{update.error.message}</small>}
      </form>
    );

  return (
    <span className="fulfilment-actions">
      {next && (
        <button
          className="primary"
          disabled={update.isPending}
          onClick={() => (next.status === "SHIPPED" ? setShipping(true) : update.mutate({ status: next.status }))}
        >
          {next.label}
        </button>
      )}
      {CANCELLABLE.includes(status) && (
        <button
          className="danger"
          disabled={update.isPending}
          onClick={() => {
            if (window.confirm("Cancel this order? The customer will be notified.")) update.mutate({ status: "CANCELLED" });
          }}
        >
          Cancel order
        </button>
      )}
      {update.error && <small className="form-error">{update.error.message}</small>}
    </span>
  );
}
