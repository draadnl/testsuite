import { Link, usePage } from "@inertiajs/react";
import { useEffect, type ReactNode } from "react";
import { initials } from "@/components/testsuite";
import "../../css/testsuite.css";

export default function TestsuiteLayout({ children }: { children: ReactNode }) {
    const { url, props } = usePage<{
        auth: { user: { name: string; email: string } | null; beheer?: boolean };
    }>();
    const user = props.auth.user;
    const current =
        url === "/"
            ? "starten"
            : url.startsWith("/checks")
              ? "checks"
              : url.startsWith("/tests/")
                ? "test"
                : url.startsWith("/analyse")
                  ? "analyse"
                  : "tests";

    // Open uitklaplijsten sluiten bij een klik ernaast, zoals in de mockup.
    useEffect(() => {
        const close = (e: MouseEvent) =>
            document
                .querySelectorAll<HTMLDetailsElement>(".msel[open], .who[open]")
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
                        <details className="who">
                            <summary aria-label={`Menu van ${user.name}`}>
                                <span className="avatar" aria-hidden="true">
                                    {initials(user.name)}
                                </span>
                            </summary>
                            <div className="who-pop">
                                <div className="who-me">
                                    <b>{user.name}</b>
                                    <span>{user.email}</span>
                                </div>
                                {props.auth.beheer && (
                                    <Link href="/analyse" aria-current={url.startsWith("/analyse") ? "page" : undefined}>
                                        Analyse
                                    </Link>
                                )}
                                <Link href="/logout" method="post" as="button">
                                    Uitloggen
                                </Link>
                            </div>
                        </details>
                    )}
                </div>
            </header>
            <main>
                <div className="wrap">{children}</div>
            </main>
        </>
    );
}
