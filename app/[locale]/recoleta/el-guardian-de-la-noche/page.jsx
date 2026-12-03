import { RoomBookingFloat } from "@/app/[locale]/components/RoomBookingFloat";
import "@/app/[locale]/sass/pages/room.scss";
import { TrackRoomView } from "@/app/[locale]/components/TrackRoomView";
import { FooterMini, Navbar} from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRoomProductJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { ElGuardianDeLaNocheComponent } from "@/app/[locale]/sections/salas/ElGuardianDeLaNocheComponent";

export const generateMetadata = createGenerateMetadata("/recoleta/el-guardian-de-la-noche");

export default async function ElGuardianDeLaNoche({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const roomName = locale === "en" ? "The Guardian of the Shadows" : "El Guardian de la Noche";
    const productJsonLd = await buildRoomProductJsonLd({
        locale,
        roomKey: "guardian",
        room: messages.rooms.guardian,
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
                    { name: roomName, path: "/recoleta/el-guardian-de-la-noche" },
                ])),
            }}
        />
        <TrackRoomView roomKey="guardian" />
        <Navbar roomKey="guardian" />
        <ElGuardianDeLaNocheComponent />
        <FooterMini />
        <RoomBookingFloat roomKey="guardian" locale={locale} />
    </>
}
