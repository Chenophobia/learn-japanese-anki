import { Login } from "./pages/Login.tsx";

async function signOut() {
  const res = await fetch("/logout", { method: "POST" });
  const data = (await res.json()) as { redirectTo: string };
  window.location.href = data.redirectTo;
}

export function App() {
  if (window.location.pathname === "/login") return <Login />;

  return (
    <main className="mx-auto w-full max-w-3xl p-4 sm:p-6">
      <div className="flex items-start justify-between">
        <h1 className="text-ink text-2xl font-semibold">Learn Japanese</h1>
        <button
          type="button"
          onClick={signOut}
          className="border-hairline text-ink-muted hover:text-ink rounded-md border px-3 py-1.5 text-sm"
        >
          Sign out
        </button>
      </div>
      <p className="text-ink-muted mt-1 text-sm">The React rebuild is in progress.</p>
    </main>
  );
}
