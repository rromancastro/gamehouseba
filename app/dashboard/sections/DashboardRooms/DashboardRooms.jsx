"use client";
import { useState } from "react";
import { DashboardCard, SegmentControl } from "@/app/dashboard/components";
import { money, number, pct } from "../data/dashboard";
import "./dashboardRooms.scss";
export const DashboardRooms = ({ rooms, monthName, period, setPeriod, canViewBilling = true }) => {
  const [sort, setSort] = useState({ key: "reservations", direction: -1 });
  const sorted = [...rooms].sort((a, b) =>
    typeof a[sort.key] === "string"
      ? a[sort.key].localeCompare(b[sort.key]) * sort.direction
      : (a[sort.key] - b[sort.key]) * sort.direction,
  );
  const total = rooms.reduce((a, r) => a + r.reservations, 0);
  const changeSort = (key) =>
    setSort({ key, direction: sort.key === key ? -sort.direction : -1 });
  const cols = [
    ["name", "Sala"],
    ["reservations", "Reservas"],
    ["played", "Jugadas"],
    ...(canViewBilling ? [["revenue", "Facturación"]] : []),
    ["pax", "Pax promedio"],
    ["kids", "Con niños"],
    ["occupancy", "Ocupación"],
    ["cancel", "% cancelación"],
    ["growth", "vs. mes pasado"],
  ];
  return (
    <section id="juegos">
      <div className="section-heading">
        <h2>
          Por juego <small>{monthName} · tocá un encabezado para ordenar</small>
        </h2>
        <SegmentControl
          label="Período por juego"
          options={["Mes", "Año", "Últimos 12 meses", "Todo"]}
          value={period}
          onChange={setPeriod}
        />
      </div>
      <DashboardCard>
        <h3>Qué sala se vende más</h3>
        <div className="room-ranking">
          {[...rooms]
            .sort((a, b) => b.reservations - a.reservations)
            .map((r) => (
              <div className="ranking-row" key={r.name}>
                <span>{r.name}</span>
                <div className="ranking-track">
                  <div
                    style={{
                      width:
                        (r.reservations /
                          Math.max(1, ...rooms.map((r) => r.reservations))) *
                          100 +
                        "%",
                      background: r.color,
                    }}
                  >
                    <b>{r.reservations}</b>
                  </div>
                </div>
                <strong>
                  {Math.round((r.reservations / (total || 1)) * 100)}%
                </strong>
              </div>
            ))}
        </div>
        <div className="ranking-total">
          <b>Total</b>
          <b>{number(total)} reservas</b>
          <b>100%</b>
        </div>
      </DashboardCard>
      <DashboardCard>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {cols.map(([key, label]) => (
                  <th
                    key={key}
                    aria-sort={
                      sort.key === key
                        ? sort.direction === 1
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <button onClick={() => changeSort(key)}>
                      {label}
                      {sort.key === key
                        ? sort.direction === 1
                          ? " ↑"
                          : " ↓"
                        : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.name}>
                  <td>
                    <i
                      className={
                        "dot " + (r.site === "Palermo" ? "red" : "teal")
                      }
                    />
                    {r.name}
                  </td>
                  <td>{r.reservations}</td>
                  <td>{r.played}</td>
                  {canViewBilling && <td>{money(r.revenue)}</td>}
                  <td>{number(r.pax)}</td>
                  <td>{pct(r.kids)}</td>
                  <td title={r.occupancyDetails.coveredDays+'/'+r.occupancyDetails.totalDays+' días registrados; no se cuentan plazas como turnos'}>{pct(r.occupancy)}</td>
                  <td>{r.cancel}%</td>
                  <td className={r.growth < 0 ? "negative" : "positive"}>{pct(r.growth)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DashboardCard>
    </section>
  );
};
