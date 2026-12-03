import { RoomBookingFloat } from "@/app/[locale]/components/RoomBookingFloat";
import "@/app/[locale]/sass/pages/room.scss";
import { TrackRoomView } from "@/app/[locale]/components/TrackRoomView";
import { FooterMini, Navbar} from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRoomProductJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { ElOtroLadoComponent } from "@/app/[locale]/sections/salas/ElOtroLadoComponent";

export const generateMetadata = createGenerateMetadata("/recoleta/el-otro-lado");

export default async function ElOtroLado({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const roomName = locale === "en" ? "The Other Side" : "El Otro Lado";
    const productJsonLd = await buildRoomProductJsonLd({
        locale,
        roomKey: "elOtroLado",
        room: messages.rooms.elOtroLado,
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
                    { name: roomName, path: "/recoleta/el-otro-lado" },
                ])),
            }}
        />
        <TrackRoomView roomKey="elOtroLado" />
        <Navbar roomKey="elOtroLado" />
        <ElOtroLadoComponent />
        <FooterMini />
        <RoomBookingFloat roomKey="elOtroLado" locale={locale} />
    </>
}
