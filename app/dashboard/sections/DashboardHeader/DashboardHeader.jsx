import { SegmentControl } from "@/app/dashboard/components";
import { months } from "../data/dashboard";
import "./dashboardHeader.scss";
const syncLabel = value => {
  if (!value) return 'sin actualización registrada';
  const date = new Date(value.replace(' ', 'T') + (value.endsWith('Z') ? '' : 'Z'));
  if (!Number.isFinite(date.getTime())) return 'sin actualización registrada';
  const options = {timeZone:'America/Argentina/Buenos_Aires'};
  const day = new Intl.DateTimeFormat('es-AR',{...options,day:'numeric',month:'long'}).format(date);
  const time = new Intl.DateTimeFormat('es-AR',{...options,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
  return `datos al ${day}, ${time} h`;
};
export const DashboardHeader = ({
  month,
  setMonth,
  site,
  setSite,
  report,
  pending,
  demo = false,
}) => (
  <header className="dashboard-header">
    <div>
      <p className="eyebrow">{demo ? "ESCAPE STUDIO DEMO" : "GAME HOUSE"}</p>
      <h1>
        Dashboard de reservas · {months[month]} {report.year}
      </h1>
      <p>
        Bookeo ·{" "}
        {pending
          ? "Actualizando…"
          : syncLabel(report.coverage.lastSync)}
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
        options={demo ? ["Todas las sedes", "Sede Norte", "Sede Sur"] : ["Todas las sedes", "Recoleta", "Palermo"]}
        value={demo ? ({Recoleta: "Sede Norte", Palermo: "Sede Sur"}[site] || site) : site}
        onChange={value => setSite(demo ? ({"Sede Norte": "Recoleta", "Sede Sur": "Palermo"}[value] || value) : value)}
      />
    </div>
  </header>
);
