import { RoomBookingFloat } from "@/app/[locale]/components/RoomBookingFloat";
import "@/app/[locale]/sass/pages/room.scss";
import { TrackRoomView } from "@/app/[locale]/components/TrackRoomView";
import { FooterMini, Navbar} from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRoomProductJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { InfiltradosComponent } from "@/app/[locale]/sections/salas/InfiltradosComponent";

export const generateMetadata = createGenerateMetadata("/recoleta/infiltrados-en-la-casa-blanca");

export default async function Infiltrados({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const productJsonLd = await buildRoomProductJsonLd({
        locale,
        roomKey: "infiltrados",
        room: messages.rooms.infiltrados,
        roomList: messages.rooms.list,
        fallbackPrices: messages.common.prices.items,
    });

    return <>
        {productJsonLd && (
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                    __html: JSON.stringify(productJsonLd),
                }}
            />
        )}
        <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
                __html: JSON.stringify(buildBreadcrumbListJsonLd(locale, [
                    { name: "Recoleta", path: "/recoleta" },
                    { name: "Infiltrados en la Casa Blanca", path: "/recoleta/infiltrados-en-la-casa-blanca" },
                ])),
            }}
        />
        <TrackRoomView roomKey="infiltrados" />
        <Navbar roomKey="infiltrados" />
        <InfiltradosComponent />
        <FooterMini />
        <RoomBookingFloat roomKey="infiltrados" locale={locale} />
    </>
}
