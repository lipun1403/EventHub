import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search, SlidersHorizontal, RotateCcw, PlusCircle, ShieldCheck } from "lucide-react";
import { apiFetch } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import EventCard from "../components/EventCard.jsx";
import BookingModal from "../components/BookingModal.jsx";

const INITIAL_FILTERS = {
  eventCode: "",
  name: "",
  venue: "",
  category: "all",
  startDate: "",
  endDate: "",
  minPrice: "",
  maxPrice: "",
};

export default function EventsDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "admin";

  const [events, setEvents] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(null);

  async function fetchUpcomingEvents() {
    setLoading(true);
    try {
      const res = await apiFetch("/events");
      setEvents(res.data || []);
    } catch (err) {
      console.error("Failed to fetch upcoming events:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchUpcomingEvents();
  }, []);

  async function handleSearch(e) {
    e.preventDefault();
    setLoading(true);

    const params = new URLSearchParams();
    if (filters.eventCode.trim()) params.set("eventCode", filters.eventCode.trim());
    if (filters.name.trim()) params.set("name", filters.name.trim());
    if (filters.venue.trim()) params.set("venue", filters.venue.trim());
    if (filters.category && filters.category !== "all") {
      params.set("category", filters.category);
    }
    if (filters.startDate) params.set("startDate", filters.startDate);
    if (filters.endDate) params.set("endDate", filters.endDate);
    if (filters.minPrice !== "") params.set("minPrice", filters.minPrice);
    if (filters.maxPrice !== "") params.set("maxPrice", filters.maxPrice);

    try {
      const queryString = params.toString();
      const res = await apiFetch(
        queryString ? `/events/search?${queryString}` : "/events"
      );
      setEvents(res.data || []);
    } catch (err) {
      console.error("Event search failed:", err);
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setFilters(INITIAL_FILTERS);
    fetchUpcomingEvents();
  }

  async function handleQuickBookByCode() {
    const code = filters.eventCode.trim();
    if (!code) {
      console.error("Enter an event code to book directly");
      return;
    }

    try {
      const res = await apiFetch(
        `/events/search?eventCode=${encodeURIComponent(code)}`
      );
      const matches = res.data || [];
      setEvents(matches);

      const exactMatch =
        matches.find(
          (ev) => ev.eventCode.toUpperCase() === code.toUpperCase()
        ) || (matches.length === 1 ? matches[0] : null);

      if (!exactMatch) {
        console.error(`No upcoming bookable event found for code "${code.toUpperCase()}"`);
        return;
      }

      if (new Date(exactMatch.dateTime) <= new Date()) {
        console.error(`Event "${exactMatch.name}" has already started`);
        return;
      }

      if (exactMatch.seatsAvailable <= 0) {
        console.error(`Event "${exactMatch.name}" is sold out`);
        return;
      }

      setSelectedEvent(exactMatch);
    } catch (err) {
      console.error("Quick book by code failed:", err);
    }
  }

  async function handleBook(eventId, tickets, paymentAuth = {}) {
    const res = await apiFetch(`/events/${eventId}/book`, {
      method: "POST",
      body: JSON.stringify({ tickets, ...paymentAuth }),
    });
    const booking = res.data;
    const txnNote = booking.payment?.transactionId
      ? ` (Payment ${booking.payment.transactionId})`
      : "";
    setNotice(
      `Booked ${booking.tickets} ticket(s) for ${booking.event?.name || "event"} — Total ₹${Number(booking.totalPrice).toFixed(2)}${txnNote}`
    );
    setEvents((prev) =>
      prev.map((ev) =>
        ev._id === eventId
          ? { ...ev, seatsAvailable: ev.seatsAvailable - tickets }
          : ev
      )
    );
  }

  async function handleQuickAddSeats(eventId, seats) {
    try {
      const res = await apiFetch(`/events/${eventId}/add-seats`, {
        method: "POST",
        body: JSON.stringify({ seats }),
      });
      setEvents((prev) => prev.map((ev) => (ev._id === eventId ? res.data : ev)));
      setNotice(`Added ${seats} seats to "${res.data.name}"`);
    } catch (err) {
      console.error("Failed to add seats:", err);
    }
  }

  async function handleQuickDelete(event) {
    try {
      await apiFetch(`/events/${event._id}`, { method: "DELETE" });
      setEvents((prev) => prev.filter((ev) => ev._id !== event._id));
      setNotice(`Deleted "${event.name}"`);
    } catch (err) {
      console.error("Failed to delete event:", err);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            Upcoming Events
          </h1>
          <p className="text-sm text-slate-400">
            Discover live experiences, filter by category or budget, and reserve seats instantly.
          </p>
        </div>

        {isAdmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin Mode
            </span>
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-400"
            >
              <PlusCircle className="h-4 w-4" />
              Create Event
            </Link>
          </div>
        ) : (
          <span className="inline-flex w-fit items-center rounded-full border border-indigo-500/40 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-300">
            User Mode — Browse &amp; Book
          </span>
        )}
      </section>

      <form
        onSubmit={handleSearch}
        className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg"
      >
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200">
          <SlidersHorizontal className="h-4 w-4 text-indigo-400" />
          <span>Search & Filter Events</span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <input
            type="text"
            placeholder="Event code (e.g. CONC-7A3F19)..."
            value={filters.eventCode}
            onChange={(e) =>
              setFilters((p) => ({ ...p, eventCode: e.target.value.toUpperCase() }))
            }
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm uppercase text-white outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            placeholder="Event name..."
            value={filters.name}
            onChange={(e) => setFilters((p) => ({ ...p, name: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            placeholder="Venue..."
            value={filters.venue}
            onChange={(e) => setFilters((p) => ({ ...p, venue: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          />
          <select
            value={filters.category}
            onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          >
            <option value="all">All Categories</option>
            <option value="concert">Concert</option>
            <option value="conference">Conference</option>
            <option value="sports">Sports</option>
            <option value="theatre">Theatre</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              placeholder="Min ₹"
              value={filters.minPrice}
              onChange={(e) => setFilters((p) => ({ ...p, minPrice: e.target.value }))}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
            <input
              type="number"
              min="0"
              placeholder="Max ₹"
              value={filters.maxPrice}
              onChange={(e) => setFilters((p) => ({ ...p, maxPrice: e.target.value }))}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>
          <input
            type="date"
            aria-label="Start date"
            value={filters.startDate}
            onChange={(e) => setFilters((p) => ({ ...p, startDate: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          />
          <input
            type="date"
            aria-label="End date"
            value={filters.endDate}
            onChange={(e) => setFilters((p) => ({ ...p, endDate: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
          />
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-1">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
            >
              <Search className="h-4 w-4" />
              <span>Search</span>
            </button>
            {filters.eventCode.trim() && (
              <button
                type="button"
                onClick={handleQuickBookByCode}
                className="inline-flex items-center justify-center rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                Book by Code
              </button>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </form>

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-64 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
            />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 p-12 text-center">
          <p className="text-base font-medium text-slate-300">
            No upcoming events match your search.
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing filters or ask an admin to create new events.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {events.map((event) => (
            <EventCard
              key={event._id}
              event={event}
              isAdmin={isAdmin}
              onSelectBook={setSelectedEvent}
              onAddSeats={handleQuickAddSeats}
              onEdit={(ev) => navigate(`/admin?edit=${ev._id}`)}
              onDelete={handleQuickDelete}
            />
          ))}
        </div>
      )}

      <BookingModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onConfirm={handleBook}
      />
    </div>
  );
}
