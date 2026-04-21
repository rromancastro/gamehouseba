import Calendar from "react-calendar";

export const CalendarComponent = ({fechaDeEntrega, setFechaDeEntrega, setShowCalendar}) => {

    const formatearMesAnio = (_, date) => {
        const mes = new Intl.DateTimeFormat("es-AR", { month: "long" }).format(date);
        const anio = new Intl.DateTimeFormat("es-AR", { year: "numeric" }).format(date);

        return `${mes} ${anio}`.toUpperCase();
    };

    const formatearDiaCorto = (_, date) =>
        new Intl.DateTimeFormat("es-AR", { weekday: "short" })
            .format(date)
            .replace(".", "")
            .slice(0, 3)
            .toUpperCase();

    return (
        <div id="calendarContainer">
            <Calendar
                calendarType="iso8601"
                className="giftCardCalendar"
                formatMonthYear={formatearMesAnio}
                formatShortWeekday={formatearDiaCorto}
                locale="es-AR"
                minDate={new Date()}
                next2Label={null}
                onChange={(value) => {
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
