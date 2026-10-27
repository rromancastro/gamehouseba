import { DashboardCard } from "@/app/dashboard/components";
import { months, money, pct } from "../data/dashboard";
import { variation } from '@/app/lib/dashboard/report.mjs';
import "./dashboardPrices.scss";
export const DashboardPrices = ({ month, year, prices }) => (
  <section id="precios">
    <div className="section-heading">
      <h2>
        Precios{" "}
        <small>
          precio habitual observado por persona, sin promoción · referencia 4 pax · {year}
        </small>
      </h2>
    </div>
    <DashboardCard>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {[
                "Mes",
                "2 pax",
                "3 pax",
                "4 pax (ref.)",
                "5 pax",
                "6 pax",
                "Aumento 4 pax",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.slice(0, month + 1).map((m, i) => {
              const p = prices.months[i].values;
              const change = variation(p[2],i ? prices.months[i-1].values[2] : prices.previousDecember[2]);
              return (
                <tr key={m}>
                  <td>{m.slice(0, 3)}</td>
                  {p.map((v, j) => (
                    <td key={j} title={v == null ? 'Sin reservas sin promoción para este tamaño de grupo' : 'Importe por persona más frecuente en reservas sin promoción; no es una tarifa oficial'}>{j === 2 ? <b>{money(v)}</b> : money(v)}</td>
                  ))}
                  <td
                    className={change < 0 ? "negative" : "positive"}
                  >
                    {pct(change)}
                  </td>
                </tr>
              );
            })}
            <tr className="total-row">
              <td>Variación del año</td>
              {prices.groups.map((size, i) => {
                const known = prices.months.slice(0,month+1).map(r=>r.values[i]).filter(v=>v!=null);
                const baseline = prices.previousDecember[i] ?? known[0];
                const change = known.length ? variation(known.at(-1),baseline) : null;
                return <td key={size} className={change < 0 ? 'negative' : 'positive'} title="Desde diciembre anterior; si no hay datos, desde el primer mes observado del año">{pct(change)}</td>;
              })}
              <td />
            </tr>
          </tbody>
        </table>
      </div>
    </DashboardCard>
  </section>
);
