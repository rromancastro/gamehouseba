import { useLocale } from "next-intl";
import Link from "next/link"

export const LinkComponent = ({ href, children, className, target = '' }) => {
    const locale = useLocale();

    const withLocale = (path) => {
        if (path === '/') return `/${locale}`;
        return `/${locale}${path}`;
    };
    return <Link href={withLocale(`${href}`)} target={target} className={className}>{children}</Link>
}