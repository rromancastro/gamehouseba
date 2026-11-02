import { DashboardCard, BarChart } from "@/app/dashboard/components";
import { months, number, pct } from "../data/dashboard";
import { variation } from "@/app/lib/dashboard/report.mjs";
import "./dashboardAnnual.scss";
const wholeNumber = value => value == null ? number(value) : number(Math.round(value));
export const DashboardAnnual = ({ report, month }) => {
  const total = report.yearSummary.played;
  const current = report.annual.map((r) => (r.hasData ? r.reservations : null));
  const annual = report.previousAnnual.map(r => r.played);
  const change = variation(total, report.yearPrevious);
  const tableTotal=current.reduce((sum,value)=>sum+(value??0),0);
  const tablePrevious=current.some((value,i)=>value!=null&&annual[i]==null)?null:current.reduce((sum,value,i)=>sum+(value!=null?annual[i]:0),0);
  const tableChange=variation(tableTotal,tablePrevious);
  const roomMonths=report.annual.reduce((sum,row,i)=>sum+(current[i]!=null?row.rooms:0),0);
  const previousRoomMonths=report.previousAnnual.reduce((sum,row,i)=>sum+(current[i]!=null?(row.rooms??0):0),0);
  const tablePerRoom=roomMonths?tableTotal/roomMonths:null;
  const tablePreviousPerRoom=tablePrevious!=null&&previousRoomMonths?tablePrevious/previousRoomMonths:null;
  const tablePerRoomChange=variation(tablePerRoom,tablePreviousPerRoom);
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
          Promedio reservas por sala: <b>{wholeNumber(report.yearPerRoom)}</b> por mes · año pasado <b>{wholeNumber(report.previousPerRoom)}</b> ·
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
                const change = variation(current[i], previous.played);
                const currentPerRoom=currentRow.rooms ? current[i]/currentRow.rooms : null;
                const previousPerRoom=previous.rooms ? previous.played/previous.rooms : null;
                const perRoomChange = variation(currentPerRoom, previousPerRoom);
                return (
                  <tr key={m}>
                    <td>
                      {m}
                    </td>
                    <td>{number(previous.rooms)}</td>
                    <td>{current[i] != null ? currentRow.rooms : "—"}</td>
                    <td>{number(previous.played)}</td>
                    <td>
                      {current[i] != null
                        ? number(current[i])
                        : "—"}
                    </td>
                    <td className={change < 0 ? "negative" : "positive"}>
                      {pct(change)}
                    </td>
                    <td>{wholeNumber(previousPerRoom)}</td>
                    <td>{current[i] != null ? wholeNumber(currentPerRoom) : "—"}</td>
                    <td className={perRoomChange < 0 ? "negative" : "positive"}>
                      {current[i] != null ? pct(perRoomChange) : "—"}
                    </td>
                  </tr>
                );
              })}
              <tr className="total-row">
                <td>Total reservado</td>
                <td />
                <td />
                <td>{number(tablePrevious)}</td>
                <td>{number(tableTotal)}</td>
                <td className={tableChange < 0 ? "negative" : "positive"}>{pct(tableChange)}</td>
                <td>{wholeNumber(tablePreviousPerRoom)} /mes</td>
                <td>{wholeNumber(tablePerRoom)} /mes</td>
                <td className={tablePerRoomChange < 0 ? "negative" : "positive"}>{pct(tablePerRoomChange)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DashboardCard>
      <DashboardCard>
        <h3>Comparación anual · {report.year - 1} vs. {report.year}</h3>
        <BarChart
          showValues
          labels={months}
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
