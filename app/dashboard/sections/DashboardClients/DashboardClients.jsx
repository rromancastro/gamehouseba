import { Fragment } from "react";
import { DashboardCard, SegmentControl } from "@/app/dashboard/components";

import "./dashboardClients.scss";
export const DashboardClients = ({
  period,
  setPeriod,
  data,
  monthName,
  report,
}) => {
  const titles = [
    "Dia en el que mas se vende",
    "Día que más juegan",
    "Horario en que más compran",
    "Nuevos vs. recurrentes",
    "Tamaño de grupo",
    "Anticipación de la reserva",
    "Experiencia previa",
    "Reservas con niños",
    "Promociones",
    "Reservas de los martes con PROMO MARTES",
  ];
  const clientGroups = report.clients.groups.map(([, items, color], index) => {
    const visible = index === 3 ? items.filter(r => r.label !== 'Sin contacto') : items;
    return [titles[index], visible.map(r => r.label), visible.map(r => r.value), color];
  });
  return (
    <section id="clientes">
      <div className="section-heading">
        <h2>
          Clientes <small>reservas confirmadas · {monthName}</small>
        </h2>
        <SegmentControl
          label="Período de clientes"
          options={["Mes", "Año", "Últimos 12 meses", "Todo"]}
          value={period}
          onChange={setPeriod}
        />
      </div>
      <DashboardCard>
        <h3>Fin de semana vs. semana</h3>
        <div className="two-columns weekend">
          {[
            [
              "Jugadas (por día de juego)",
              report.clients.weekend[0] ?? 0,
              "#3689e6",
              data.played,
            ],
            [
              "Vendidas (por día en que reservan)",
              report.clients.weekend[1] ?? 0,
              "#dc5422",
              data.reservations,
            ],
          ].map(([label, value, color, total]) => (
            <div key={label}>
              <p>{label}</p>
              <div
                className="weekend-track"
                style={{ background: color + "66" }}
              >
                <b style={{ width: value + "%", background: color }}>
                  Fin de semana {value}%
                </b>
                <b>Semana {100 - value}%</b>
              </div>
              <div className="key-row">
                <span>Vie a dom: {Math.round((total * value) / 100)}</span>
                <span>
                  Lun a jue: {Math.round((total * (100 - value)) / 100)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </DashboardCard>
      <div className="client-grid">
        {clientGroups.map(
          ([title, labels, values, color = "#d74c86"], group) => (
            <DashboardCard key={title} className={group < 3 ? "wide" : ""}>
              <h3>{title}</h3>
              {group === 3 && <p>En base a los datos MAIL, NOMBRE o TELEFONO de la reserva</p>}
              <div className="client-bars">
                {labels.map((label, i) => {
                  const value = values[i];
                  return (
                    <Fragment key={label}>
                    <div
                      className={i === 0 ? "leading" : ""}
                      style={{ "--bar-color": color }}
                    >
                      <span title={label}>{label}</span>
                      <div className="client-track">
                        <i
                          style={{
                            width: (value / (values[0] || 1)) * 100 + "%",
                            background:
                              i === 0
                                ? color
                                : group < 2
                                  ? color + "66"
                                  : "#5c5c59",
                          }}
                        />
                      </div>
                      <b>{value}%</b>
                    </div>
                    {group === 3 && label === "Recurrentes" && report.clients.repeatCustomers.distribution.map(({times, count, percent}) => (
                      <div key={times} className="repeat-customer-detail">
                        <span>{times >= 5 ? "5 o más veces" : times + " veces"}</span>
                        <div className="client-track"><i style={{width: percent + "%", background: color}} /></div>
                        <b title={count + " clientes"}>{percent}%</b>
                      </div>
                    ))}
                    </Fragment>
                  );
                })}
              </div>
            </DashboardCard>
          ),
        )}
      </div>
    </section>
  );
};
