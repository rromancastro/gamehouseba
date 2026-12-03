import { RoomBookingFloat } from "@/app/[locale]/components/RoomBookingFloat";
import "@/app/[locale]/sass/pages/room.scss";
import { TrackRoomView } from "@/app/[locale]/components/TrackRoomView";
import { FooterMini, Navbar } from "@/app/[locale]/components";
import { buildBreadcrumbListJsonLd, buildRoomProductJsonLd, createGenerateMetadata } from "@/app/lib/seo";
import { getLocaleMessages } from "@/app/lib/localeMessages";
import { TheBarberShopComponent } from "@/app/[locale]/sections/salas/TheBarberShopComponent";

export const generateMetadata = createGenerateMetadata("/palermo/the-barber-shop");

export default async function TheBarberShop({ params }) {
    const { locale } = await params;
    const messages = getLocaleMessages(locale);
    const productJsonLd = await buildRoomProductJsonLd({
        locale,
        roomKey: "theBarberShop",
        room: messages.rooms.theBarberShop,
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
                    { name: "New York", path: "/palermo" },
                    { name: "The Barber Shop", path: "/palermo/the-barber-shop" },
                ])),
            }}
        />
        <TrackRoomView roomKey="theBarberShop" />
        <Navbar roomKey="theBarberShop" />
        <TheBarberShopComponent />
        <FooterMini />
        <RoomBookingFloat roomKey="theBarberShop" locale={locale} />
    </>
}
