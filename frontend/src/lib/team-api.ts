const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

export async function teamRequest<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(API + path, {
    ...options, credentials: "include",
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  });
  if (response.status === 401) {
    window.location.replace("/login");
    throw new Error("Session expired");
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || "Request failed");
  return result.data as T;
}
