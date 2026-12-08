import { Link, usePage } from '@inertiajs/react';
import { useEffect, type ReactNode } from 'react';
import '../../css/testsuite.css';

export default function TestsuiteLayout({ children }: { children: ReactNode }) {
    const { url } = usePage();
    const current = url === '/' ? 'starten' : url.startsWith('/tests/') ? 'test' : 'tests';

    // Open uitklaplijsten sluiten bij een klik ernaast, zoals in de mockup.
    useEffect(() => {
        const close = (e: MouseEvent) => document.querySelectorAll<HTMLDetailsElement>('.msel[open]').forEach((d) => !d.contains(e.target as Node) && (d.open = false));
        document.addEventListener('click', close);

        return () => document.removeEventListener('click', close);
    }, []);

    return (
        <>
            <header className="top">
                <div className="wrap">
                    <Link className="logo" href="/" aria-label="Draad Testsuite, naar start">
                        <img src="/draad-logo-licht.svg" alt="" width={84} height={30} />
                        <span>Testsuite</span>
                    </Link>
                    <nav className="tabs" aria-label="Schermen">
                        <Link href="/" aria-current={current === 'starten' ? 'page' : undefined}>
                            Test starten
                        </Link>
                        <Link href="/tests" aria-current={current !== 'starten' ? 'page' : undefined}>
                            Alle tests
                        </Link>
                    </nav>
                    <div className="who">
                        <span className="avatar" role="img" aria-label="Demo-gebruiker" title="Demo-gebruiker">
                            FH
                        </span>
                    </div>
                </div>
            </header>
            <main>
                <div className="wrap">{children}</div>
            </main>
        </>
    );
}
