import { useLocale } from "next-intl";
import Link from "next/link"

export const LinkComponent = ({ href, children, className }) => {
    const locale = useLocale();

    const withLocale = (path) => {
        if (path === '/') return `/${locale}`;
        return `/${locale}${path}`;
    };
    return <Link href={withLocale(`${href}`)} className={className}>{children}</Link>
}