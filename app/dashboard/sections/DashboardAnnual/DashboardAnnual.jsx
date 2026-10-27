import { DashboardCard, BarChart } from "@/app/dashboard/components";
import { months, number, pct } from "../data/dashboard";
import { variation } from "@/app/lib/dashboard/report.mjs";
import "./dashboardAnnual.scss";
export const DashboardAnnual = ({ report, month }) => {
  const total = report.yearSummary.played;
  const current = report.annual.map((r) => (r.hasData ? r.played : null));
  const annual = report.previousAnnual.map(r => r.played);
  const change = variation(total, report.yearPrevious);
  return (
    <section id="anual">
      <div className="section-heading">
        <h2>
          Año{" "}
          <small>
            acumulado desde el 1 de enero, contra el mismo período del año
            pasado
          </small>
        </h2>
      </div>
      <DashboardCard className="highlight">
        <p>Reservas acumuladas del año</p>
        <div className="big-value">{number(Math.round(total))}</div>
        <p>
          Por fecha reservada (día de juego) · Año pasado a esta fecha:{" "}
          <b>{number(report.yearPrevious)}</b> · <span className={"badge " + (change < 0 ? "negative" : "positive")}>{pct(change)}</span>
        </p>
        <p>
          Promedio reservas por sala: <b>{number(report.yearPerRoom)}</b> por mes · año pasado <b>{number(report.previousPerRoom)}</b> ·
          objetivo <b>{number(report.target)}</b>
        </p>
      </DashboardCard>
      <DashboardCard>
        <div className="table-scroll">
          <table className="compact-table">
            <thead>
              <tr>
                <th />
                <th colSpan="2">Salas</th>
                <th colSpan="3">Reservas</th>
                <th colSpan="3">Por sala</th>
              </tr>
              <tr>
                {[
                  "Mes",
                  report.year - 1,
                  report.year,
                  report.year - 1,
                  report.year,
                  "Var.",
                  report.year - 1,
                  report.year,
                  "Var.",
                ].map((x, i) => (
                  <th key={i}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => {
                const previous = report.previousAnnual[i];
                const currentRow = report.annual[i];
                const change = variation(current[i], previous.comparedPlayed ?? previous.played);
                const perRoomChange = variation(currentRow.perRoom, previous.perRoom);
                return (
                  <tr key={m}>
                    <td>
                      {m}
                      {i === month && !report.coverage.complete && report.cutoffDay
                        ? " (al " +
                          report.cutoffDay +
                          ")"
                        : ""}
                    </td>
                    <td>{number(previous.rooms)}</td>
                    <td>{current[i] != null ? currentRow.rooms : "—"}</td>
                    <td>{number(previous.comparedPlayed ?? previous.played)}</td>
                    <td>
                      {current[i] != null
                        ? number(current[i])
                        : "—"}
                    </td>
                    <td className={change < 0 ? "negative" : "positive"}>
                      {pct(change)}
                    </td>
                    <td>{number(previous.perRoom)}</td>
                    <td>{current[i] != null ? number(currentRow.perRoom) : "—"}</td>
                    <td className={perRoomChange < 0 ? "negative" : "positive"}>
                      {current[i] != null ? pct(perRoomChange) : "—"}
                    </td>
                  </tr>
                );
              })}
              <tr className="total-row">
                <td>Total a la fecha</td>
                <td />
                <td />
                <td>{number(report.yearPrevious)}</td>
                <td>{number(Math.round(total))}</td>
                <td className={change < 0 ? "negative" : "positive"}>{pct(change)}</td>
                <td>{number(report.previousPerRoom)} /mes</td>
                <td>{number(report.yearPerRoom)} /mes</td>
                <td className={report.perRoomVariation < 0 ? "negative" : "positive"}>{pct(report.perRoomVariation)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DashboardCard>
      <DashboardCard>
        <h3>Comparación anual · {report.year - 1} vs. {report.year}</h3>
        <BarChart
          showValues
          labels={months.map((m) => m.slice(0, 3))}
          series={[
            {
              name: String(report.year - 1),
              values: annual,
              color: "#5c5c59",
            },
            {
              name: String(report.year),
              values: current.map((v, i) => v),
              color: "#3689e6",
            },
          ]}
        />
      </DashboardCard>
    </section>
  );
};
