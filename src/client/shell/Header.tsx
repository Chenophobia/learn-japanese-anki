import { navigate } from "./router.ts";
import { ThemeToggle } from "./ThemeToggle.tsx";

const LINKS: ReadonlyArray<{ href: string; label: string }> = [
  { href: "/", label: "Map" },
  { href: "/study", label: "Study" },
  { href: "/stats", label: "Stats" },
];

async function signOut() {
  const res = await fetch("/logout", { method: "POST" });
  const data = (await res.json()) as { redirectTo: string };
  window.location.href = data.redirectTo;
}

function onLinkClick(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  event.preventDefault();
  navigate(href);
}

export function Header({ path }: { path: string }) {
  return (
    <header className="border-hairline bg-surface sticky top-0 z-10 border-b">
      <nav
        className="mx-auto flex w-full max-w-3xl items-center gap-1 p-2 sm:gap-2 sm:p-4"
        aria-label="Primary"
      >
        {LINKS.map((link) => {
          const isActive = path === link.href;
          return (
            <a
              key={link.href}
              href={link.href}
              onClick={(event) => onLinkClick(event, link.href)}
              aria-current={isActive ? "page" : undefined}
              className={`hover:text-ink focus-visible:ring-accent relative rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none sm:px-3 dark:hover:bg-white/10 ${
                isActive ? "text-ink font-semibold" : "text-ink-muted font-medium"
              }`}
            >
              {link.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="bg-accent pointer-events-none absolute inset-x-1.5 bottom-0.5 h-0.5 rounded-full"
                />
              )}
            </a>
          );
        })}

        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <button
            type="button"
            onClick={signOut}
            className="text-ink-muted hover:text-ink focus-visible:ring-accent rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-black/5 focus-visible:ring-2 focus-visible:outline-none sm:px-3 dark:hover:bg-white/10"
          >
            Sign out
          </button>
        </div>
      </nav>
    </header>
  );
}
