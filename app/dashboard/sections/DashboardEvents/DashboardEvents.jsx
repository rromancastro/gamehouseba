import { DashboardCard, BarChart } from "@/app/dashboard/components";
import { months, number, pct } from "../data/dashboard";
import { variation } from "@/app/lib/dashboard/report.mjs";
import "./dashboardEvents.scss";
export const DashboardEvents = ({ report, month }) => {
  const eventsPrevious = report.previousAnnual.map(r => r.events);
  const eventsCurrent = report.annual.map((r) => (r.hasData ? r.events : null));
  const factor = 1;
  return (
    <section id="eventos">
      <div className="section-heading">
        <h2>
          Eventos{" "}
          <small>
            juegos de eventos (nombre que empieza con EV#) · {report.year - 1} vs. {report.year}
          </small>
        </h2>
      </div>
      <DashboardCard>
        <div className="table-scroll">
          <table className="compact-table events-table">
            <thead>
              <tr>
                <th />
                <th colSpan="3">Eventos (juegos)</th>
              </tr>
              <tr>
                <th>Mes</th>
                <th>{report.year - 1}</th>
                <th>{report.year}</th>
                <th>Var.</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m, i) => {
                const previous = report.previousAnnual[i].comparedEvents ?? eventsPrevious[i];
                const v = variation(eventsCurrent[i], previous);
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
                    <td>{number(previous)}</td>
                    <td>{number(eventsCurrent[i])}</td>
                    <td className={v >= 0 ? "positive" : "negative"}>
                      {pct(v)}
                    </td>
                  </tr>
                );
              })}
              <tr className="total-row">
                <td>Total a la fecha</td>
                <td>{number(report.eventsPrevious)}</td>
                <td>
                  {number(
                    Math.round(
                      eventsCurrent
                        .slice(0, month + 1)
                        .reduce((a, b) => a + b, 0) * factor,
                    ),
                  )}
                </td>
                <td className="positive">{pct(variation(eventsCurrent.slice(0,month+1).reduce((a,b)=>a+(b||0),0),report.eventsPrevious))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DashboardCard>
      <DashboardCard>
        <h3>Eventos mes a mes</h3>
        <BarChart
          compact
          labels={months.map((m) => m.slice(0, 3))}
          series={[
            {
              name: String(report.year - 1),
              values: eventsPrevious,
              color: "#5c5c59",
            },
            {
              name: String(report.year),
              values: eventsCurrent,
              color: "#9741d3",
            },
          ]}
        />
      </DashboardCard>
    </section>
  );
};
