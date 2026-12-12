import { Link, NavLink, useNavigate } from "react-router-dom";
import { Ticket, CalendarDays, ShieldCheck, LogOut, User as UserIcon } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();


  async function handleLogout() {
    await logout();
    navigate("/auth");
  }

  const linkClass = ({ isActive }) =>
    `inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition ${
      isActive
        ? "bg-indigo-600 text-white"
        : "text-slate-300 hover:text-white hover:bg-slate-800"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-white">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Ticket className="h-5 w-5" />
          </span>
          <span>EventHub</span>
        </Link>

        {user && (
          <nav className="flex items-center gap-1 sm:gap-2">
            <NavLink to="/" end className={linkClass}>
              <CalendarDays className="h-4 w-4" />
              <span>Events</span>
            </NavLink>
            <NavLink to="/bookings" className={linkClass}>
              <Ticket className="h-4 w-4" />
              <span>My Bookings</span>
            </NavLink>
            {user.role === "admin" && (
              <NavLink to="/admin" className={linkClass}>
                <ShieldCheck className="h-4 w-4 text-amber-300" />
                <span>Manage Events</span>
              </NavLink>
            )}
          </nav>
        )}

        {user && (
          <div className="flex items-center gap-3">
            <Link
              to="/profile"
              title="Open profile dashboard"
              className="flex items-center gap-2 rounded-xl border border-transparent px-2.5 py-1.5 transition hover:border-slate-700 hover:bg-slate-900"
            >
              <div className="text-right">
                <p className="text-sm font-medium text-slate-100">{user.fullName}</p>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                    user.role === "admin"
                      ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                      : "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40"
                  }`}
                >
                  {user.role === "admin" ? (
                    <ShieldCheck className="h-3 w-3" />
                  ) : (
                    <UserIcon className="h-3 w-3" />
                  )}
                  {user.role}
                </span>
              </div>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
