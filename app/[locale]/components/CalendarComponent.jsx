import Calendar from "react-calendar";
import { useLocale } from "next-intl";

export const CalendarComponent = ({fechaDeEntrega, setFechaDeEntrega, setShowCalendar, onInvalidDate, maxDate}) => {
    const locale = useLocale();
    const calendarLocale = locale === "en" ? "en-US" : "es-AR";
    const calendarType = locale === "en" ? "gregory" : "iso8601";

    const formatearMesAnio = (_, date) => {
        const mes = new Intl.DateTimeFormat(calendarLocale, { month: "long" }).format(date);
        const anio = new Intl.DateTimeFormat(calendarLocale, { year: "numeric" }).format(date);

        return `${mes} ${anio}`.toUpperCase();
    };

    const formatearDiaCorto = (_, date) =>
        new Intl.DateTimeFormat(calendarLocale, { weekday: "short" })
            .format(date)
            .replace(".", "")
            .slice(0, 3)
            .toUpperCase();

    return (
        <div id="calendarContainer">
            <Calendar
                calendarType={calendarType}
                className="giftCardCalendar"
                formatMonthYear={formatearMesAnio}
                formatShortWeekday={formatearDiaCorto}
                locale={calendarLocale}
                minDate={new Date()}
                maxDate={maxDate}
                next2Label={null}
                onChange={(value) => {
                    if (onInvalidDate?.(value)) return;

                    setFechaDeEntrega(value);
                    setShowCalendar(false);
                }}
                prev2Label={null}
                showNeighboringMonth={false}
                value={fechaDeEntrega}
            />
        </div>
    );
};
