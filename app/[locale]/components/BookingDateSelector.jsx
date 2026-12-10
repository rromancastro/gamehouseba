"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { TbCalendar, TbChevronLeft, TbChevronRight } from "react-icons/tb";
import { CalendarComponent } from "./CalendarComponent";
import { bookingDateKey, getBookingDayOptions } from "@/app/lib/bookingDateSelector.mjs";

export function BookingDateSelector({ value, maxDate, onChange, onInvalidDate }) {
    const t = useTranslations("booking.dateSelector");
    const locale = useLocale();
    const language = locale === "en" ? "en-US" : "es-AR";
    const rootRef = useRef(null);
    const trackRef = useRef(null);
    const selectedRef = useRef(null);
    const calendarButtonRef = useRef(null);
    const [calendarOpen, setCalendarOpen] = useState(false);
    const days = useMemo(() => getBookingDayOptions(new Date(), maxDate), [maxDate]);
    const selectedKey = bookingDateKey(value);
    const monthFormatter = new Intl.DateTimeFormat(language, { month: "long" });
    const month = monthFormatter.format(value);
    const weekday = new Intl.DateTimeFormat(language, { weekday: "short" });
    const fullDate = new Intl.DateTimeFormat(language, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

    useEffect(() => {
        const navbar = document.querySelector("nav");
        const root = rootRef.current;
        if (!root || !navbar) return;
        const measure = () => {
            root.style.setProperty("--booking-navbar-bottom", `${Math.max(0, navbar.getBoundingClientRect().bottom) + 8}px`);
        };
        const observer = new ResizeObserver(measure);
        observer.observe(navbar);
        window.addEventListener("resize", measure);
        measure();
        return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
    }, []);

    useEffect(() => {
        const revealSelected = () => {
            const track = trackRef.current;
            const selected = selectedRef.current;
            if (!track || !selected) return;
            track.scrollTo({ left: selected.offsetLeft - (track.clientWidth - selected.offsetWidth) / 2, behavior: "instant" });
        };
        const frame = requestAnimationFrame(revealSelected);
        window.addEventListener("resize", revealSelected);
        return () => { cancelAnimationFrame(frame); window.removeEventListener("resize", revealSelected); };
    }, [selectedKey]);

    useEffect(() => {
        if (!calendarOpen) return;
        const outside = event => { if (!rootRef.current?.contains(event.target)) setCalendarOpen(false); };
        const escape = event => {
            if (event.key !== "Escape") return;
            setCalendarOpen(false);
            calendarButtonRef.current?.focus();
        };
        document.addEventListener("pointerdown", outside);
        document.addEventListener("keydown", escape);
        return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
    }, [calendarOpen]);

    function selectDate(date) {
        if (onInvalidDate?.(date)) return;
        onChange(date);
        setCalendarOpen(false);
    }

    function scrollDays(direction) {
        const track = trackRef.current;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        track?.scrollBy({ left: direction * track.clientWidth * .8, behavior: reducedMotion ? "instant" : "smooth" });
    }

    return <div id="bookingDateSelector" className="bookingDateSelector" ref={rootRef}>
        <div className="bookingDateSelector__header">
            <h2 id="bookingDateSelectorTitle">{month}</h2>
            <div className="bookingDateSelector__actions">
                <button className="bookingDateSelector__scrollButton" type="button" onClick={() => scrollDays(-1)} aria-label={t("previousDays")}><TbChevronLeft aria-hidden="true" /></button>
                <button className="bookingDateSelector__scrollButton" type="button" onClick={() => scrollDays(1)} aria-label={t("nextDays")}><TbChevronRight aria-hidden="true" /></button>
                <button ref={calendarButtonRef} type="button" className="bookingDateSelector__calendarButton" aria-label={t("calendar")} title={t("calendar")}
                    aria-expanded={calendarOpen} aria-controls="bookingDateSelectorCalendar" onClick={() => setCalendarOpen(open => !open)}>
                    <TbCalendar aria-hidden="true" />
                </button>
            </div>
        </div>
        <div className="bookingDateSelector__track" ref={trackRef} role="group" aria-label={t("chooseDay")}>
            {days.map((day, index) => <Fragment key={day.key}>
                {index > 0 && day.date.getMonth() !== days[index - 1].date.getMonth() && <span className="bookingDateSelector__monthDivider">
                    {monthFormatter.format(day.date)}
                </span>}
                <button type="button" ref={day.key === selectedKey ? selectedRef : undefined}
                className="bookingDateSelector__day" data-date={day.key} disabled={day.past || day.beyond} aria-pressed={day.key === selectedKey}
                aria-current={day.today ? "date" : undefined} aria-label={fullDate.format(day.date)} onClick={() => selectDate(day.date)}>
                <span className="bookingDateSelector__weekday">{day.today ? t("today") : weekday.format(day.date).replace(/\./g, "")}</span>
                <span className="bookingDateSelector__number">{day.date.getDate()}</span>
                <span className="bookingDateSelector__marker" aria-hidden="true">{day.depositDay && <span className="bookingDateSelector__dot" />}</span>
                </button>
            </Fragment>)}
        </div>
        {calendarOpen && <div id="bookingDateSelectorCalendar" className="bookingDateSelector__calendar" role="dialog" aria-label={t("calendar")}>
            <CalendarComponent fechaDeEntrega={value} setFechaDeEntrega={selectDate} setShowCalendar={setCalendarOpen} maxDate={maxDate} />
        </div>}
    </div>;
}
