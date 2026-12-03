import { RoomBookingFloat } from "@/app/[locale]/components/RoomBookingFloat";
import "@/app/[locale]/sass/pages/room.scss";
import { TrackRoomView } from "@/app/[locale]/components/TrackRoomView";
import { FooterMini, Navbar} from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRoomProductJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { LaGranEstafaComponent } from "@/app/[locale]/sections/salas/LaGranEstafaComponent";

export const generateMetadata = createGenerateMetadata("/recoleta/la-gran-estafa");

export default async function LaGranEstafa({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const productJsonLd = await buildRoomProductJsonLd({
        locale,
        roomKey: "laGranEstafa",
        room: messages.rooms.laGranEstafa,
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
                    { name: "La Gran Estafa", path: "/recoleta/la-gran-estafa" },
                ])),
            }}
        />
        <TrackRoomView roomKey="laGranEstafa" />
        <Navbar roomKey="laGranEstafa" />
        <LaGranEstafaComponent />
        <FooterMini />
        <RoomBookingFloat roomKey="laGranEstafa" locale={locale} />
    </>
}
