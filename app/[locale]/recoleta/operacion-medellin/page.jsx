import { RoomBookingFloat } from "@/app/[locale]/components/RoomBookingFloat";
import "@/app/[locale]/sass/pages/room.scss";
import { TrackRoomView } from "@/app/[locale]/components/TrackRoomView";
import { FooterMini, Navbar} from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRoomProductJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { OperacionMedellinComponent } from "@/app/[locale]/sections/salas/OperacionMedellinComponent";

export const generateMetadata = createGenerateMetadata("/recoleta/operacion-medellin");

export default async function OperacionMedellin({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const productJsonLd = await buildRoomProductJsonLd({
        locale,
        roomKey: "operacionMedellin",
        room: messages.rooms.operacionMedellin,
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
                    { name: "Operacion Medellin", path: "/recoleta/operacion-medellin" },
                ])),
            }}
        />
        <TrackRoomView roomKey="operacionMedellin" />
        <Navbar roomKey="operacionMedellin" />
        <OperacionMedellinComponent />
        <FooterMini />
        <RoomBookingFloat roomKey="operacionMedellin" locale={locale} />
    </>
}
