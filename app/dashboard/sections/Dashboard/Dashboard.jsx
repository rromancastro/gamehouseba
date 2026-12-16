"use client";
import { useState, useTransition } from "react";
import { DashboardHeader } from "../DashboardHeader/DashboardHeader";
import { DashboardSummary } from "../DashboardSummary/DashboardSummary";
import { DashboardReservations, DashboardDailySalesComparison } from "../DashboardReservations/DashboardReservations";
import { DashboardAnnual } from "../DashboardAnnual/DashboardAnnual";
import { DashboardRooms } from "../DashboardRooms/DashboardRooms";
import {DashboardCapacity} from '../DashboardCapacity/DashboardCapacity';
import { DashboardEvents } from "../DashboardEvents/DashboardEvents";
import { DashboardClients } from "../DashboardClients/DashboardClients";
import { DashboardPrices } from "../DashboardPrices/DashboardPrices";
import { DashboardCard } from "@/app/dashboard/components";
import { months, money, number, pct } from "../data/dashboard";
import "./dashboard.scss";
import { useRouter } from "next/navigation";
import { useDashboardRealtime } from "../../useDashboardRealtime";
const links = [
  ["resumen", "Resumen"],
  ["reservas-vendidas", "Reservas vs. vendidas, día a día"],
  ["reservas", "Reservas del mes"],
  ["anual", "Año"],
  ["sedes", "Por sede"],
  ["juegos", "Por juego"],
  ["ocupacion", "Ocupación y capacidad"],
  ["eventos", "Eventos"],
  ["clientes", "Clientes"],
  ["precios", "Precios"],
];
export const Dashboard = ({ report, demo = false, canViewBilling = true }) => {
  useDashboardRealtime(report.revision, !demo);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const onFilter = (key, value) =>
    startTransition(() =>
      router.replace(
        (demo ? "/dashboard/demo?" : "/dashboard?") +
          new URLSearchParams({ ...report.filters, [key]: value }),
        { scroll: false },
      ),
    );
  const month = Number(report.filters.month.slice(5)) - 1;
  const year = report.year;
  const setMonth = (value) => onFilter("month", value);
  const site = report.filters.site,
    setSite = (value) => onFilter("site", value);
  const [view, setView] = useState("Resumen");
  const [summaryDay,setSummaryDay] = useState(null);
  const dailySummary=report.dailySummaries.find(day=>day.date===summaryDay)||report.dailySummaries.find(day=>day.date===report.defaultSummaryDay)||report.dailySummaries[0];
  const roomPeriod = report.filters.roomPeriod,
    setRoomPeriod = (value) => onFilter("roomPeriod", value);
  const clientPeriod = report.filters.clientPeriod,
    setClientPeriod = (value) => onFilter("clientPeriod", value);
  const selected = report.rooms,
    periodRooms = report.periodRooms;
  const data = {
    ...report.summary,
    recovered: null,
  };
  const { revenue } = data;
  const played = data.reservationsThroughToday;
  const charts = {
    ...report.charts,
  };

  return (
    <main className="dashboard" aria-busy={pending}>
      <DashboardHeader
        demo={demo}
        report={report}
        pending={pending}
        month={month}
        setMonth={setMonth}
        site={site}
        setSite={setSite}
      />
      <DashboardSummary
        canViewBilling={canViewBilling}
        demo={demo}
        report={report}
        data={data}
        rooms={selected}
        view={view}
        setView={setView}
        site={demo ? ({ Recoleta: "Sede Norte", Palermo: "Sede Sur" }[site] || site) : site}
        dailySummary={dailySummary}
        setSummaryDay={setSummaryDay}
      />
      <nav className="dashboard-nav" aria-label="Secciones del dashboard">
        {links.map(([id, label]) => (
          <a href={"#" + id} key={id}>
            {label}
          </a>
        ))}
      </nav>
      <DashboardDailySalesComparison data={data} month={month} year={year} charts={charts} />
      <DashboardReservations canViewBilling={canViewBilling} data={data} month={month} year={year} charts={charts} />
      <DashboardAnnual report={report} month={month} />
      <section id="sedes">
        <div className="section-heading">
          <h2>
            Por sede <small>reservas del 1 a hoy, incluyendo todos los horarios de hoy</small>
          </h2>
        </div>
        <DashboardCard>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Sede",
                    "Reservas",
                    "% del total",
                    ...(canViewBilling ? ["Facturación"] : []),
                    "Proyección",
                    "vs. mes pasado",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {["Recoleta", "Palermo"]
                  .filter((s) => site === "Todas las sedes" || s === site)
                  .map((s, i) => {
                    const rows = selected.filter((r) => r.site === s);
                    const p = report.venueReservationsThroughToday.find(r=>r.name===s)?.reservations || 0;
                    return (
                      <tr key={s}>
                        <td>
                          <i
                            className={
                              "dot " + (s === "Palermo" ? "red" : "teal")
                            }
                          />
                          {demo ? (s === "Recoleta" ? "Sede Norte" : "Sede Sur") : s}
                        </td>
                        <td>{p}</td>
                        <td>
                          {played ? Math.round((p / played) * 100) : "—"}%
                        </td>
                        {canViewBilling && <td>
                          {money(rows.reduce((a, r) => a + r.revenue, 0))}
                        </td>}
                        <td>{number(report.sitesReport.find(r => r.name === s)?.projection)}</td>
                        <td className={report.venueReservationsThroughToday.find(r => r.name === s)?.growth < 0 ? "negative" : "positive"}>{pct(report.venueReservationsThroughToday.find(r => r.name === s)?.growth)}</td>
                      </tr>
                    );
                  })}
                <tr className="total-row">
                  <td>Todas</td>
                  <td>{played}</td>
                  <td>100%</td>
                  {canViewBilling && <td>{money(revenue)}</td>}
                  <td>{number(data.projection)}</td>
                  <td className={data.reservationsThroughTodayVariation < 0 ? "negative" : "positive"}>{pct(data.reservationsThroughTodayVariation)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </DashboardCard>
      </section>
      <DashboardRooms
        canViewBilling={canViewBilling}
        rooms={periodRooms}
        monthName={report.monthLabel}
        period={roomPeriod}
        setPeriod={setRoomPeriod}
      />
      <DashboardCapacity data={report.capacity} monthLabel={report.monthLabel} />
      <DashboardEvents report={report} month={month} />
      <DashboardClients
        report={report}
        period={clientPeriod}
        setPeriod={setClientPeriod}
        monthName={report.monthLabel}
      />
      <DashboardPrices month={month} year={year} prices={report.prices} />
      <footer>
        GAME HOUSE · Bookeo Dashboard{" "}
        <span>
          Datos importados ·{" "}
          {report.coverage.complete ? "mes completo" : "cobertura parcial"}
        </span>
        <a href="#resumen">Volver al resumen ↑</a>
      </footer>
    </main>
  );
};
