const API_BASE = import.meta.env.VITE_API_URL || "/api";

export async function apiFetch(endpoint, options = {}) {
  const token = localStorage.getItem("accessToken");
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
    credentials: "include",
  });

  const text = await response.text();
  let payload = {};
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = {};
    }
  }

  if (!response.ok) {
    const error = new Error(
      payload.message || `Request failed (HTTP ${response.status})`
    );
    error.statusCode = response.status;
    console.error(`[API Error] ${options.method || "GET"} ${endpoint} (${response.status}):`, error.message);
    throw error;
  }

  return payload;
}
