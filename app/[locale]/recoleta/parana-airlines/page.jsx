import { RoomBookingFloat } from "@/app/[locale]/components/RoomBookingFloat";
import "@/app/[locale]/sass/pages/room.scss";
import { TrackRoomView } from "@/app/[locale]/components/TrackRoomView";
import { FooterMini, Navbar} from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRoomProductJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { ParanaAirlinesComponent } from "@/app/[locale]/sections/salas/ParanaAirlinesComponent";

export const generateMetadata = createGenerateMetadata("/recoleta/parana-airlines");

export default async function ParanaAirlines({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const productJsonLd = await buildRoomProductJsonLd({
        locale,
        roomKey: "paranaAirlines",
        room: messages.rooms.paranaAirlines,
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
                    { name: "Parana Airlines", path: "/recoleta/parana-airlines" },
                ])),
            }}
        />
        <TrackRoomView roomKey="paranaAirlines" />
        <Navbar roomKey="paranaAirlines" />
        <ParanaAirlinesComponent />
        <FooterMini />
        <RoomBookingFloat roomKey="paranaAirlines" locale={locale} />
    </>
}
