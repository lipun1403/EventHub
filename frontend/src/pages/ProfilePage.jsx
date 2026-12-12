import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  MapPin,
  Ticket,
  ShieldCheck,
  User as UserIcon,
  XCircle,
  PlusCircle,
  Pencil,
  IndianRupee,
  Users,
  BarChart3,
} from "lucide-react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";

export default function ProfilePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [bookings, setBookings] = useState([]);
  const [managedData, setManagedData] = useState({
    events: [],
    summary: {
      totalEvents: 0,
      upcomingEvents: 0,
      pastEvents: 0,
      totalSeatsAvailable: 0,
      totalTicketsSold: 0,
      totalRevenue: 0,
    },
  });
  const [scope, setScope] = useState("all");
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState(null);

  async function fetchManagedWithFallback(selectedScope) {
    try {
      const managedRes = await apiFetch(`/events/managed?scope=${selectedScope}`);
      return managedRes.data;
    } catch (err) {
      if (err.statusCode !== 404) {
        throw err;
      }

      const fallbackRes = await apiFetch("/events/search?includePast=true");
      const rawEvents = (fallbackRes.data || [])
        .map((ev) => ({
          ...ev,
          confirmedBookings: 0,
          cancelledBookings: 0,
          ticketsSold: 0,
          totalRevenue: 0,
          totalCapacity: ev.seatsAvailable,
          isCreatedByMe: ev.createdBy === user?._id,
        }))
        .filter((ev) => (selectedScope === "mine" ? ev.isCreatedByMe : true));

      const summary = rawEvents.reduce(
        (acc, ev) => {
          acc.totalEvents += 1;
          if (new Date(ev.dateTime) > new Date()) acc.upcomingEvents += 1;
          else acc.pastEvents += 1;
          acc.totalSeatsAvailable += ev.seatsAvailable;
          return acc;
        },
        {
          totalEvents: 0,
          upcomingEvents: 0,
          pastEvents: 0,
          totalSeatsAvailable: 0,
          totalTicketsSold: 0,
          totalRevenue: 0,
        }
      );

      return { events: rawEvents, summary };
    }
  }

  async function loadDashboard(selectedScope = scope) {
    setLoading(true);
    try {
      const bookingsRes = await apiFetch("/bookings/me");
      setBookings(bookingsRes.data || []);

      if (isAdmin) {
        const managed = await fetchManagedWithFallback(selectedScope);
        setManagedData(managed);
      }
    } catch (err) {
      console.error("Failed to load profile dashboard:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard(scope);
  }, [isAdmin, scope]);

  async function handleCancelBooking(bookingId) {
    setCancellingId(bookingId);
    try {
      await apiFetch(`/bookings/${bookingId}/cancel`, { method: "POST" });
      await loadDashboard(scope);
    } catch (err) {
      console.error("Failed to cancel booking:", err);
    } finally {
      setCancellingId(null);
    }
  }

  const bookingStats = bookings.reduce(
    (acc, item) => {
      acc.total += 1;
      if (item.status === "confirmed") {
        acc.confirmed += 1;
        acc.tickets += item.tickets;
        acc.spent = Number((acc.spent + item.totalPrice).toFixed(2));
      } else {
        acc.cancelled += 1;
      }
      return acc;
    },
    { total: 0, confirmed: 0, cancelled: 0, tickets: 0, spent: 0 }
  );

  const initials = (user?.fullName || "U")
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      {/* Profile Identity Header */}
      <section className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-800 bg-slate-900/90 p-6 shadow-lg sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <div
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl text-xl font-bold ${
              isAdmin
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "bg-indigo-600/30 text-indigo-300 border border-indigo-500/40"
            }`}
          >
            {initials}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-white">{user?.fullName}</h1>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider ${
                  isAdmin
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border-indigo-500/40 bg-indigo-500/15 text-indigo-300"
                }`}
              >
                {isAdmin ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <UserIcon className="h-3.5 w-3.5" />
                )}
                {user?.role}
              </span>
            </div>
            <p className="text-sm text-slate-400">
              @{user?.username} &middot; {user?.email}
            </p>
            {user?.createdAt && (
              <p className="text-xs text-slate-500">
                Member since {new Date(user.createdAt).toLocaleDateString()}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/"
            className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Browse Events
          </Link>
          {isAdmin && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <PlusCircle className="h-4 w-4" />
              Create Event
            </Link>
          )}
        </div>
      </section>

      {/* Booking Summary Metrics */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Your Booking Activity
        </h2>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs text-slate-400">Total Bookings</p>
            <p className="mt-1 text-2xl font-bold text-white">{bookingStats.total}</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs text-slate-400">Confirmed / Cancelled</p>
            <p className="mt-1 text-2xl font-bold text-white">
              <span className="text-emerald-400">{bookingStats.confirmed}</span>
              <span className="text-slate-600"> / </span>
              <span className="text-slate-400">{bookingStats.cancelled}</span>
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs text-slate-400">Active Tickets</p>
            <p className="mt-1 text-2xl font-bold text-white">{bookingStats.tickets}</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <p className="text-xs text-slate-400">Total Spent</p>
            <p className="mt-1 text-2xl font-bold text-indigo-300">
              ₹{bookingStats.spent.toFixed(2)}
            </p>
          </div>
        </div>
      </section>

      {/* Admin Managed Events + Metadata */}
      {isAdmin && (
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold text-white">
                <BarChart3 className="h-5 w-5 text-amber-400" />
                <span>Events Managed &amp; Metadata</span>
              </h2>
              <p className="text-sm text-slate-400">
                Inventory, ticket sales, booking breakdown, and revenue per event.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setScope("all")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  scope === "all"
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                All Events
              </button>
              <button
                type="button"
                onClick={() => setScope("mine")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  scope === "mine"
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Created by Me
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-4">
              <p className="text-xs text-slate-400">Events Managed</p>
              <p className="mt-1 text-2xl font-bold text-white">
                {managedData.summary.totalEvents}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {managedData.summary.upcomingEvents} upcoming &middot;{" "}
                {managedData.summary.pastEvents} past
              </p>
            </div>
            <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-4">
              <p className="text-xs text-slate-400">Tickets Sold</p>
              <p className="mt-1 text-2xl font-bold text-emerald-400">
                {managedData.summary.totalTicketsSold}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-4">
              <p className="text-xs text-slate-400">Seats Remaining</p>
              <p className="mt-1 text-2xl font-bold text-white">
                {managedData.summary.totalSeatsAvailable}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-4">
              <p className="text-xs text-slate-400">Gross Revenue</p>
              <p className="mt-1 text-2xl font-bold text-amber-300">
                ₹{Number(managedData.summary.totalRevenue || 0).toFixed(2)}
              </p>
            </div>
          </div>

          {loading ? (
            <div className="h-40 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50" />
          ) : managedData.events.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
              <p className="text-sm text-slate-300">
                No managed events found for this filter.
              </p>
              <Link
                to="/admin"
                className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-400 hover:text-amber-300"
              >
                <PlusCircle className="h-4 w-4" />
                Create your first event
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {managedData.events.map((ev) => {
                const eventDate = new Date(ev.dateTime);
                const isPast = eventDate <= new Date();
                const isSoldOut = ev.seatsAvailable <= 0;

                return (
                  <article
                    key={ev._id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-md"
                  >
                    <div className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-4 sm:flex-row sm:items-start">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-indigo-300">
                            {ev.eventCode}
                          </span>
                          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs capitalize text-slate-300">
                            {ev.category}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isPast
                                ? "bg-slate-700/60 text-slate-400"
                                : isSoldOut
                                  ? "bg-rose-500/15 text-rose-300"
                                  : "bg-emerald-500/15 text-emerald-300"
                            }`}
                          >
                            {isPast ? "Past" : isSoldOut ? "Sold Out" : "Upcoming"}
                          </span>
                          {ev.isCreatedByMe && (
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-xs text-amber-300">
                              Created by You
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-semibold text-white">{ev.name}</h3>
                        {ev.description && (
                          <p className="text-sm text-slate-400">{ev.description}</p>
                        )}
                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5 text-indigo-400" />
                            {eventDate.toLocaleString()}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-indigo-400" />
                            {ev.venue}
                          </span>
                        </div>
                      </div>

                      <Link
                        to={`/admin?edit=${ev._id}`}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                      >
                        <Pencil className="h-3.5 w-3.5 text-indigo-400" />
                        Manage / Edit
                      </Link>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
                      <div>
                        <p className="text-xs text-slate-500">Ticket Price</p>
                        <p className="font-semibold text-white">
                          ₹{Number(ev.ticketPrice).toFixed(2)}
                        </p>
                      </div>
                      <div>
                        <p className="flex items-center gap-1 text-xs text-slate-500">
                          <Users className="h-3 w-3" /> Seats Left / Cap
                        </p>
                        <p className="font-semibold text-white">
                          {ev.seatsAvailable} / {ev.totalCapacity}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Tickets Sold</p>
                        <p className="font-semibold text-emerald-400">
                          {ev.ticketsSold}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Bookings (Conf / Canc)</p>
                        <p className="font-semibold text-white">
                          {ev.confirmedBookings} / {ev.cancelledBookings}
                        </p>
                      </div>
                      <div>
                        <p className="flex items-center gap-1 text-xs text-slate-500">
                          <IndianRupee className="h-3 w-3" /> Revenue
                        </p>
                        <p className="font-semibold text-amber-300">
                          ₹{Number(ev.totalRevenue || 0).toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-800/70 pt-3 text-xs text-slate-500">
                      <span>Event ID: {ev._id}</span>
                      <span>Created: {new Date(ev.createdAt).toLocaleString()}</span>
                      <span>Updated: {new Date(ev.updatedAt).toLocaleString()}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* User Bookings Section (shown for both User and Admin) */}
      <section className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-white">
            <Ticket className="h-5 w-5 text-indigo-400" />
            <span>Bookings Done</span>
          </h2>
          <p className="text-sm text-slate-400">
            All ticket reservations made under your account.
          </p>
        </div>

        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50" />
        ) : bookings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-10 text-center">
            <p className="text-sm text-slate-300">
              You haven&apos;t made any bookings yet.
            </p>
            <Link
              to="/"
              className="mt-2 inline-block text-sm font-semibold text-indigo-400 hover:text-indigo-300"
            >
              Explore upcoming events
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {bookings.map((booking) => {
              const ev = booking.event;
              const eventDate = ev ? new Date(ev.dateTime) : null;
              const isPast = eventDate ? eventDate <= new Date() : true;
              const canCancel = booking.status === "confirmed" && !isPast;

              return (
                <article
                  key={booking._id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1.5">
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
                      {ev?.eventCode && (
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                          {ev.eventCode}
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-white">
                      {ev?.name || "Event Removed"}
                    </h3>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                      {eventDate && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-indigo-400" />
                          {eventDate.toLocaleString()}
                        </span>
                      )}
                      {ev?.venue && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-indigo-400" />
                          {ev.venue}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      Booked at {new Date(booking.bookedAt).toLocaleString()}
                      {booking.payment?.transactionId && (
                        <span className="ml-2 font-mono text-emerald-400">
                          &middot; Paid ({booking.payment.method?.toUpperCase()} &middot; {booking.payment.transactionId})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-slate-800 pt-3 sm:border-t-0 sm:pt-0">
                    <div className="text-left sm:text-right">
                      <p className="text-xs text-slate-400">
                        {booking.tickets} ticket(s)
                      </p>
                      <p className="text-lg font-bold text-white">
                        ₹{Number(booking.totalPrice).toFixed(2)}
                      </p>
                    </div>

                    {canCancel && (
                      <button
                        type="button"
                        disabled={cancellingId === booking._id}
                        onClick={() => handleCancelBooking(booking._id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" />
                        {cancellingId === booking._id ? "Cancelling..." : "Cancel"}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
