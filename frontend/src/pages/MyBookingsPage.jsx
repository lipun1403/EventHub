import { useEffect, useState } from "react";
import { Calendar, MapPin, Ticket, XCircle } from "lucide-react";
import { apiFetch } from "../api/client.js";

export default function MyBookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

  async function loadBookings() {
    setLoading(true);
    try {
      const res = await apiFetch("/bookings/me");
      setBookings(res.data || []);
    } catch (err) {
      console.error("Failed to load bookings:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function handleCancel(bookingId) {
    setCancellingId(bookingId);
    try {
      const res = await apiFetch(`/bookings/${bookingId}/cancel`, {
        method: "POST",
      });
      setBookings((prev) =>
        prev.map((item) => (item._id === bookingId ? res.data : item))
      );
    } catch (err) {
      console.error("Failed to cancel booking:", err);
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-white">
          My Bookings
        </h1>
        <p className="text-sm text-slate-400">
          Review your confirmed and cancelled ticket reservations.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-32 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <Ticket className="mx-auto mb-3 h-8 w-8 text-slate-500" />
          <p className="text-base font-medium text-slate-300">
            You haven&apos;t booked any tickets yet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const event = booking.event;
            const eventDate = event ? new Date(event.dateTime) : null;
            const isPast = eventDate ? eventDate <= new Date() : true;
            const canCancel = booking.status === "confirmed" && !isPast;

            return (
              <article
                key={booking._id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                        booking.status === "confirmed"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-700/60 text-slate-400"
                      }`}
                    >
                      {booking.status}
                    </span>
                    {event?.eventCode && (
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                        {event.eventCode}
                      </span>
                    )}
                  </div>

                  <h2 className="text-lg font-semibold text-white">
                    {event?.name || "Event Removed"}
                  </h2>

                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-400">
                    {eventDate && (
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-4 w-4 text-indigo-400" />
                        {eventDate.toLocaleString()}
                      </span>
                    )}
                    {event?.venue && (
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-indigo-400" />
                        {event.venue}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-500">
                    Booked on {new Date(booking.bookedAt).toLocaleString()}
                    {booking.payment?.transactionId && (
                      <span className="ml-2 font-mono text-emerald-400">
                        &middot; Paid ({booking.payment.method?.toUpperCase()} &middot; {booking.payment.transactionId})
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-5 border-t border-slate-800 pt-3 sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-sm text-slate-400">
                      {booking.tickets} ticket(s)
                    </p>
                    <p className="text-xl font-bold text-white">
                      ₹{Number(booking.totalPrice).toFixed(2)}
                    </p>
                  </div>

                  {canCancel && (
                    <button
                      type="button"
                      disabled={cancellingId === booking._id}
                      onClick={() => handleCancel(booking._id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" />
                      <span>
                        {cancellingId === booking._id ? "Cancelling..." : "Cancel"}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
