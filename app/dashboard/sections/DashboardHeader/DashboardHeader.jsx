import { SegmentControl } from "@/app/dashboard/components";
import { months } from "../data/dashboard";
import "./dashboardHeader.scss";
export const DashboardHeader = ({
  month,
  setMonth,
  site,
  setSite,
  report,
  pending,
}) => (
  <header className="dashboard-header">
    <div>
      <p className="eyebrow">GAME HOUSE</p>
      <h1>
        Dashboard de reservas · {months[month]} {report.year}
      </h1>
      <p>
        Bookeo ·{" "}
        {pending
          ? "Actualizando…"
          : report.coverage.ranges
              .map((r) => r.from + " al " + r.to)
              .join(" · ")}
      </p>
    </div>
    <div className="header-filters">
      <label>
        Mes{" "}
        <select
          value={report.filters.month}
          onChange={(e) => setMonth(e.target.value)}
        >
          {report.months.map(key => (
            <option key={key} value={key}>
              {months[Number(key.slice(5)) - 1]} {key.slice(0,4)}
            </option>
          ))}
        </select>
      </label>
      <SegmentControl
        label="Sede"
        options={["Todas las sedes", "Recoleta", "Palermo"]}
        value={site}
        onChange={setSite}
      />
    </div>
  </header>
);
