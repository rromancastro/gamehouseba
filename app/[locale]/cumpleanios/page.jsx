import "@/app/[locale]/sass/pages/cumpleanios.scss";
import { createGenerateMetadata } from "@/app/lib/seo";
import CumpleaniosPageClient from "./CumpleaniosPageClient";

export const generateMetadata = createGenerateMetadata("/cumpleanios");

export default function Cumpleanios() {
    return <CumpleaniosPageClient />;
}
