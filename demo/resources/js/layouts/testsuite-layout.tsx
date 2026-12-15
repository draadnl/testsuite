import { Link, usePage } from "@inertiajs/react";
import { useEffect, type ReactNode } from "react";
import { initials } from "@/components/testsuite";
import "../../css/testsuite.css";

export default function TestsuiteLayout({ children }: { children: ReactNode }) {
    const { url, props } = usePage<{
        auth: { user: { name: string; email: string } | null };
    }>();
    const user = props.auth.user;
    const current =
        url === "/"
            ? "starten"
            : url.startsWith("/checks")
              ? "checks"
              : url.startsWith("/tests/")
                ? "test"
                : "tests";

    // Open uitklaplijsten sluiten bij een klik ernaast, zoals in de mockup.
    useEffect(() => {
        const close = (e: MouseEvent) =>
            document
                .querySelectorAll<HTMLDetailsElement>(".msel[open]")
                .forEach(
                    (d) => !d.contains(e.target as Node) && (d.open = false),
                );
        document.addEventListener("click", close);

        return () => document.removeEventListener("click", close);
    }, []);

    return (
        <>
            <header className="top">
                <div className="wrap">
                    <Link
                        className="logo"
                        href="/"
                        aria-label="Draad Testsuite, naar start"
                    >
                        <img
                            src="/draad-logo-licht.svg"
                            alt=""
                            width={84}
                            height={30}
                        />
                        <span>Testsuite</span>
                    </Link>
                    {user && (
                        <nav className="tabs" aria-label="Schermen">
                            <Link
                                href="/"
                                aria-current={
                                    current === "starten" ? "page" : undefined
                                }
                            >
                                Test starten
                            </Link>
                            <Link
                                href="/tests"
                                aria-current={
                                    current === "tests" || current === "test"
                                        ? "page"
                                        : undefined
                                }
                            >
                                Alle tests
                            </Link>
                            <Link
                                href="/checks"
                                aria-current={
                                    current === "checks" ? "page" : undefined
                                }
                            >
                                Checks
                            </Link>
                        </nav>
                    )}
                    {user && (
                        <div className="who">
                            <Link
                                href="/logout"
                                method="post"
                                as="button"
                                className="linkbtn who-out"
                            >
                                Uitloggen
                            </Link>
                            <span
                                className="avatar"
                                role="img"
                                aria-label={user.name}
                                title={`${user.name} (${user.email})`}
                            >
                                {initials(user.name)}
                            </span>
                        </div>
                    )}
                </div>
            </header>
            <main>
                <div className="wrap">{children}</div>
            </main>
        </>
    );
}
