import { useEffect, useState } from "react";
import { X, Ticket, Lock, CreditCard, Smartphone, Landmark, ArrowLeft } from "lucide-react";
import { apiFetch } from "../api/client.js";

export default function BookingModal({ event, onClose, onConfirm }) {
  const [step, setStep] = useState("select");
  const [tickets, setTickets] = useState(1);
  const [order, setOrder] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [cardDetails, setCardDetails] = useState({
    cardNumber: "4242 4242 4242 4242",
    expiry: "12/28",
    cvv: "123",
  });
  const [upiId, setUpiId] = useState("demo@upi");
  const [bank, setBank] = useState("HDFC Bank");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (event) {
      setStep("select");
      setTickets(1);
      setOrder(null);
      setPaymentMethod("card");
    }
  }, [event]);

  if (!event) return null;

  const totalPrice = (Number(event.ticketPrice) * Number(tickets || 0)).toFixed(2);

  async function handleProceedToPayment(e) {
    e.preventDefault();
    const count = Number(tickets);
    if (!Number.isInteger(count) || count < 1 || count > event.seatsAvailable) {
      console.error(`Please enter a whole number between 1 and ${event.seatsAvailable}`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch("/payments/create-order", {
        method: "POST",
        body: JSON.stringify({ eventId: event._id, tickets: count }),
      });
      setOrder(res.data);
      setStep("payment");
    } catch (err) {
      console.error("Failed to create payment order:", err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePayAndBook(e) {
    e.preventDefault();
    if (!order) return;

    const paymentDetails =
      paymentMethod === "card"
        ? cardDetails
        : paymentMethod === "upi"
          ? { upiId }
          : { bank };

    setSubmitting(true);
    try {
      const verifyRes = await apiFetch("/payments/verify", {
        method: "POST",
        body: JSON.stringify({
          orderId: order.orderId,
          paymentMethod,
          paymentDetails,
        }),
      });

      await onConfirm(event._id, order.tickets, {
        paymentOrderId: verifyRes.data.orderId,
        paymentSignature: verifyRes.data.paymentSignature,
      });
      onClose();
    } catch (err) {
      console.error("Payment or booking failed:", err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="font-mono text-xs text-indigo-400">{event.eventCode}</span>
            <h2 className="text-xl font-bold text-white">{event.name}</h2>
            <p className="text-sm text-slate-400">{event.venue}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close booking dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === "select" ? (
          <form onSubmit={handleProceedToPayment} className="mt-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300">
                Number of Tickets (max {event.seatsAvailable})
              </label>
              <div className="mt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setTickets((prev) => Math.max(1, Number(prev) - 1))}
                  className="h-10 w-10 rounded-xl border border-slate-700 bg-slate-800 text-lg font-bold text-white hover:bg-slate-700"
                >
                  -
                </button>
                <input
                  type="number"
                  min={1}
                  max={event.seatsAvailable}
                  step={1}
                  value={tickets}
                  onChange={(e) => setTickets(e.target.value)}
                  className="h-10 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-center font-mono text-white outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() =>
                    setTickets((prev) =>
                      Math.min(event.seatsAvailable, Number(prev) + 1)
                    )
                  }
                  className="h-10 w-10 rounded-xl border border-slate-700 bg-slate-800 text-lg font-bold text-white hover:bg-slate-700"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-4 py-3">
              <span className="text-sm text-slate-400">Total Price</span>
              <span className="text-2xl font-bold text-white">₹{totalPrice}</span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
              >
                <Lock className="h-4 w-4" />
                <span>{submitting ? "Creating Order..." : "Proceed to Payment"}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handlePayAndBook} className="mt-5 space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Lock className="h-3.5 w-3.5" />
                Free Secure Sandbox Gateway
              </span>
              <span className="font-mono">{order?.orderId}</span>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-sm">
              <span className="text-slate-400">
                {order?.tickets} ticket(s)
              </span>
              <span className="text-lg font-bold text-white">
                ₹{Number(order?.amount || totalPrice).toFixed(2)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod("card")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                  paymentMethod === "card"
                    ? "border-indigo-500 bg-indigo-500/15 text-white"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                }`}
              >
                <CreditCard className="h-3.5 w-3.5" />
                Card
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("upi")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                  paymentMethod === "upi"
                    ? "border-indigo-500 bg-indigo-500/15 text-white"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
                UPI
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("netbanking")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition ${
                  paymentMethod === "netbanking"
                    ? "border-indigo-500 bg-indigo-500/15 text-white"
                    : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                }`}
              >
                <Landmark className="h-3.5 w-3.5" />
                Bank
              </button>
            </div>

            {paymentMethod === "card" && (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-400">
                    Test Card Number (No real charge)
                  </label>
                  <input
                    type="text"
                    required
                    value={cardDetails.cardNumber}
                    onChange={(e) =>
                      setCardDetails((p) => ({ ...p, cardNumber: e.target.value }))
                    }
                    placeholder="4242 4242 4242 4242"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      Expiry (MM/YY)
                    </label>
                    <input
                      type="text"
                      required
                      value={cardDetails.expiry}
                      onChange={(e) =>
                        setCardDetails((p) => ({ ...p, expiry: e.target.value }))
                      }
                      placeholder="12/28"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-400">
                      CVV
                    </label>
                    <input
                      type="password"
                      required
                      maxLength={4}
                      value={cardDetails.cvv}
                      onChange={(e) =>
                        setCardDetails((p) => ({ ...p, cvv: e.target.value }))
                      }
                      placeholder="123"
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === "upi" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Test UPI ID (No real charge)
                </label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="name@upi"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
            )}

            {paymentMethod === "netbanking" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">
                  Select Test Bank (No real charge)
                </label>
                <select
                  value={bank}
                  onChange={(e) => setBank(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                >
                  <option value="HDFC Bank">HDFC Bank (Test)</option>
                  <option value="ICICI Bank">ICICI Bank (Test)</option>
                  <option value="State Bank of India">State Bank of India (Test)</option>
                  <option value="Axis Bank">Axis Bank (Test)</option>
                </select>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep("select")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
              >
                <Ticket className="h-4 w-4" />
                <span>
                  {submitting
                    ? "Verifying Payment..."
                    : `Pay ₹${Number(order?.amount || totalPrice).toFixed(2)} & Book`}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
