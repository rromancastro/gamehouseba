"use client"
import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import Image from "next/image"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation";

export const Navbar = () => {
    const t = useTranslations('navbar');
    const locale = useLocale();
    const pathname = usePathname();
    const router = useRouter();

    const withLocale = (path) => {
        if (path === '/') return `/${locale}`;
        return `/${locale}${path}`;
    };

    const nextLocale = locale === 'es' ? 'en' : 'es';
    const basePath = pathname.replace(/^\/(es|en)(?=\/|$)/, '') || '/';
    const localizedPath = `/${nextLocale}${basePath === '/' ? '' : basePath}`;

    const handleLanguageChange = () => {
        router.push(localizedPath);
    };

    return <nav>
        <Link href={withLocale('/')}>
            <Image src="/logo.png" alt="Logo" width={119} height={44} />
        </Link>

        <div>
            <Link href={withLocale('/sedes')}>{t('link1')}</Link>
            <Link href={withLocale('/empresas')}>{t('link2')}</Link>
            <Link href={withLocale('/cumpleanios')}>{t('link3')}</Link>
            <Link href={withLocale('/gift-card')}>{t('link4')}</Link>
        </div>

        <div>
            <Link className="button-g" href={withLocale('/')}>{t('button')}</Link>
            <p
                onClick={handleLanguageChange}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        handleLanguageChange();
                    }
                }}
                role="button"
                tabIndex={0}
            >
                {nextLocale}
            </p>
        </div>
    </nav>
}
