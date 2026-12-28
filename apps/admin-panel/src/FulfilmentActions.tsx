import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "./api";

/** The next fulfilment step for each order status, as the API allows it. */
const NEXT_STEP: Record<string, { status: string; label: string } | undefined> = {
  PENDING: { status: "CONFIRMED", label: "Confirm order" },
  CONFIRMED: { status: "PROCESSING", label: "Start processing" },
  PROCESSING: { status: "PACKED", label: "Mark packed" },
  PACKED: { status: "SHIPPED", label: "Enter tracking number" },
  SHIPPED: { status: "DELIVERED", label: "Mark delivered" },
};
const CANCELLABLE = ["PENDING", "CONFIRMED", "PROCESSING"];

/** Pack, ship (with courier and tracking number), deliver or cancel one fulfilment. */
export function FulfilmentActions({ id, status, shipment, onBooked }: {
  id: string;
  status: string;
  shipment?: { provider?: string; awb?: string };
  /** Called before the lists reload, so a filtered list can keep this order and its booking message. */
  onBooked?: () => void;
}) {
  const qc = useQueryClient();
  const [shipping, setShipping] = useState(false);
  const [courier, setCourier] = useState("");
  const [awb, setAwb] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const refresh = () =>
    Promise.all(["admin-orders", "admin-order", "shipments", "payments", "refunds", "admin-dashboard"].map((key) => qc.invalidateQueries({ queryKey: [key] })));
  const book = useMutation({
    mutationFn: () => api.post<{ awb: string; pickupRequested: boolean; pickupError?: string; trial?: boolean }>(`/shipments/admin/vendor-orders/${id}`, {}),
    onSuccess: () => {
      onBooked?.();
      return refresh();
    },
  });
  const update = useMutation({
    mutationFn: (body: Record<string, string | undefined>) => api.patch(`/admin/vendor-orders/${id}/status`, body),
    onSuccess: async () => {
      setShipping(false);
      await refresh();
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
      {status === "PACKED" && !shipment?.awb && (
        <button
          className="primary"
          disabled={book.isPending}
          onClick={() => {
            if (window.confirm("Book a courier with Shiprocket? The delivery charge is taken from your Shiprocket wallet.")) book.mutate();
          }}
        >
          {book.isPending ? "Booking…" : "Ship with Shiprocket"}
        </button>
      )}
      {next && (
        <button
          className={next.status === "SHIPPED" ? "secondary" : "primary"}
          disabled={update.isPending || book.isPending}
          onClick={() => {
            if (next.status !== "SHIPPED") return update.mutate({ status: next.status });
            // A courier booked through Shiprocket keeps its own details.
            setCourier(shipment?.awb ? (shipment.provider ?? "") : "");
            setAwb(shipment?.awb ?? "");
            setShipping(true);
          }}
        >
          {next.label}
        </button>
      )}
      {CANCELLABLE.includes(status) && (
        <button
          className="danger"
          disabled={update.isPending}
          onClick={() => {
            if (window.confirm("Cancel this order? This cannot be undone. The stock goes back, and if the customer paid online, a refund is added to Refunds for you to process.")) update.mutate({ status: "CANCELLED" });
          }}
        >
          Cancel order
        </button>
      )}
      {book.data && (
        <small role="status">
          {book.data.trial
            ? "Trial order: no real courier was booked and nothing was charged."
            : book.data.pickupRequested
            ? "Courier booked and pickup requested. Print the label in Shiprocket."
            : `Courier booked, but the pickup was not scheduled: ${book.data.pickupError ?? "unknown reason"}. Schedule it in Shiprocket.`}
        </small>
      )}
      {(book.error ?? update.error) && <small className="form-error">{(book.error ?? update.error)?.message}</small>}
    </span>
  );
}
