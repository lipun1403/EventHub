import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PlusCircle, Pencil, Trash2, Armchair } from "lucide-react";
import { apiFetch } from "../api/client.js";

const EMPTY_FORM = {
  name: "",
  venue: "",
  category: "concert",
  dateTime: "",
  ticketPrice: "",
  seatsAvailable: "",
  description: "",
};

function toLocalDateTimeInput(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export default function AdminDashboard() {
  const [searchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [editingCode, setEditingCode] = useState("");
  const [seatInputs, setSeatInputs] = useState({});
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  async function loadEvents() {
    setLoading(true);
    try {
      const res = await apiFetch("/events/search?includePast=true");
      const list = res.data || [];
      setEvents(list);
      const editTarget = searchParams.get("edit");
      if (editTarget) {
        const found = list.find((ev) => ev._id === editTarget);
        if (found) startEdit(found);
      }
    } catch (err) {
      console.error("Failed to load events:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadEvents();
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setNotice("");

    const payload = {
      ...form,
      dateTime: new Date(form.dateTime).toISOString(),
      ticketPrice: Number(form.ticketPrice),
      seatsAvailable: Number(form.seatsAvailable),
    };

    try {
      if (editingId) {
        const res = await apiFetch(`/events/${editingId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        setEvents((prev) =>
          prev.map((ev) => (ev._id === editingId ? res.data : ev))
        );
        setNotice(`Updated "${res.data.name}"`);
      } else {
        const res = await apiFetch("/events", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setEvents((prev) => [...prev, res.data]);
        setNotice(`Created "${res.data.name}" (${res.data.eventCode})`);
      }
      setForm(EMPTY_FORM);
      setEditingId(null);
      setEditingCode("");
    } catch (err) {
      console.error("Failed to save event:", err);
    }
  }

  function startEdit(ev) {
    setEditingId(ev._id);
    setEditingCode(ev.eventCode);
    setForm({
      name: ev.name,
      venue: ev.venue,
      category: ev.category,
      dateTime: toLocalDateTimeInput(ev.dateTime),
      ticketPrice: String(ev.ticketPrice),
      seatsAvailable: String(ev.seatsAvailable),
      description: ev.description || "",
    });
    setNotice("");
  }

  async function handleDelete(id, name) {
    setNotice("");
    try {
      await apiFetch(`/events/${id}`, { method: "DELETE" });
      setEvents((prev) => prev.filter((ev) => ev._id !== id));
      setNotice(`Deleted "${name}"`);
    } catch (err) {
      console.error("Failed to delete event:", err);
    }
  }

  async function handleAddSeats(id) {
    const seats = Number(seatInputs[id] || 0);
    setNotice("");
    try {
      const res = await apiFetch(`/events/${id}/add-seats`, {
        method: "POST",
        body: JSON.stringify({ seats }),
      });
      setEvents((prev) => prev.map((ev) => (ev._id === id ? res.data : ev)));
      setSeatInputs((prev) => ({ ...prev, [id]: "" }));
      setNotice(`Added ${seats} seat(s) to "${res.data.name}"`);
    } catch (err) {
      console.error("Failed to add seats:", err);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-white">
          Admin Event Management
        </h1>
        <p className="text-sm text-slate-400">
          Create, edit, delete events, and manage seat inventory.
        </p>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
          {notice}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6 shadow-lg"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
              <PlusCircle className="h-5 w-5 text-indigo-400" />
              <span>{editingId ? "Edit Event" : "Add New Event"}</span>
            </h2>
            {editingId && editingCode ? (
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-indigo-300">
                {editingCode}
              </span>
            ) : (
              <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-xs text-slate-400">
                Event code auto-generated
              </span>
            )}
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setEditingCode("");
                setForm(EMPTY_FORM);
              }}
              className="text-sm text-slate-400 hover:text-white"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Event Name"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
          />
          <input
            type="text"
            required
            placeholder="Venue"
            value={form.venue}
            onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
          />
          <select
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
          >
            <option value="concert">Concert</option>
            <option value="conference">Conference</option>
            <option value="sports">Sports</option>
            <option value="theatre">Theatre</option>
          </select>
          <input
            type="datetime-local"
            required
            value={form.dateTime}
            onChange={(e) => setForm((p) => ({ ...p, dateTime: e.target.value }))}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              required
              min="0"
              step="0.01"
              placeholder="Price (₹)"
              value={form.ticketPrice}
              onChange={(e) =>
                setForm((p) => ({ ...p, ticketPrice: e.target.value }))
              }
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
            <input
              type="number"
              required
              min="0"
              step="1"
              placeholder="Seats"
              value={form.seatsAvailable}
              onChange={(e) =>
                setForm((p) => ({ ...p, seatsAvailable: e.target.value }))
              }
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
            />
          </div>
          <input
            type="text"
            placeholder="Short description (optional)"
            value={form.description}
            onChange={(e) =>
              setForm((p) => ({ ...p, description: e.target.value }))
            }
            className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500 sm:col-span-2 lg:col-span-2"
          />
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            {editingId ? "Update Event" : "Create Event"}
          </button>
        </div>
      </form>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-white">All Events</h2>
        {loading ? (
          <div className="h-32 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50" />
        ) : events.length === 0 ? (
          <p className="text-sm text-slate-400">No events found.</p>
        ) : (
          <div className="space-y-3">
            {events.map((ev) => (
              <div
                key={ev._id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 lg:flex-row lg:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-indigo-300">
                      {ev.eventCode}
                    </span>
                    <span className="text-xs capitalize text-slate-400">
                      {ev.category}
                    </span>
                    <span className="text-xs text-slate-500">•</span>
                    <span className="text-xs text-slate-400">
                      {new Date(ev.dateTime).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-base font-semibold text-white">{ev.name}</p>
                  <p className="text-sm text-slate-400">
                    {ev.venue} — ₹{Number(ev.ticketPrice).toFixed(2)} —{" "}
                    <span className="font-medium text-slate-200">
                      {ev.seatsAvailable} seats available
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      placeholder="+ Seats"
                      value={seatInputs[ev._id] || ""}
                      onChange={(e) =>
                        setSeatInputs((p) => ({
                          ...p,
                          [ev._id]: e.target.value,
                        }))
                      }
                      className="w-24 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-sm text-white outline-none focus:border-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddSeats(ev._id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <Armchair className="h-3.5 w-3.5" />
                      Add Seats
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => startEdit(ev)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(ev._id, ev.name)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
