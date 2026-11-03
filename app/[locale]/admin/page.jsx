import "@/app/[locale]/sass/pages/admin.scss";
import { AdminComponent } from "../components/AdminComponent";
import { createGenerateNoIndexMetadata } from "@/app/lib/seo";

export const generateMetadata = createGenerateNoIndexMetadata("/admin");

export default function AdminPage() {
    return <>
        <AdminComponent />
    </>
}
