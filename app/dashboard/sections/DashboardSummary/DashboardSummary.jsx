import { DashboardCard, SegmentControl } from "@/app/dashboard/components";
import { money, number, pct } from "../data/dashboard";
import "./dashboardSummary.scss";
export const DashboardSummary = ({
  data,
  rooms,
  view,
  setView,
  site,
  report,
}) => (
  <section id="resumen">
    <div className="section-heading">
      <h2>
        Resumen <small>{site}</small>
      </h2>
      <SegmentControl
        label="Vista de resumen"
        options={["Resumen", "Por sala"]}
        value={view}
        onChange={setView}
      />
    </div>
    {view === "Por sala" ? (
      <div className="summary-grid">
        {rooms.map((r) => (
          <DashboardCard key={r.name}>
            <h3>
              <i className="dot" style={{ background: r.color }} />
              {r.name}
            </h3>
            <div className="big-value">{r.reservations}</div>
            <p>Reservas del mes</p>
            <hr />
            <div className="key-row">
              <span>Facturación</span>
              <b>{money(r.revenue)}</b>
            </div>
            <div className="key-row">
              <span>Ocupación</span>
              <b>{pct(r.occupancy)}</b>
            </div>
          </DashboardCard>
        ))}
      </div>
    ) : (
      <div className="summary-grid">
        <DashboardCard>
          <p>Reservas jugadas del mes</p>
          <div className="big-value">{number(data.played)}</div>
          <p>
            Total mes pasado <b>{number(data.previous)}</b>
          </p>
          <div className="projection">
            Proyección mes <strong>{number(data.projection)}</strong>
          </div>
          <p>Facturación adicional vs. mes pasado</p>
          <b className={data.revenueChange < 0 ? "negative" : "positive"} title="Facturación proyectada al ritmo de los días completos importados, menos el mes anterior completo">
            {money(data.revenueChange)} <span className="badge">{pct(data.revenueGrowth)}</span>
          </b>
          <hr />
          <div className="mini-stats">
            <div>
              <p>Jugadas hoy</p>
              <div className="medium-value">{number(data.today)}</div>
            </div>
            <div>
              <p>Vendidas hoy</p>
              <div className="medium-value">{number(data.soldToday)}</div>
            </div>
          </div>
        </DashboardCard>
        <DashboardCard className="highlight">
          <p>Promedio reservas por sala</p>
          <div className="big-value">
            {number(data.perRoom)}
            <span className="value-target"> / {number(data.target)}</span>
          </div>
          <div className="progress">
            <span
              style={{
                width: Math.min(100,data.targetProgress || 0) + "%",
                background: "#25b7e3",
              }}
            />
          </div>
          <p>
            Faltan <b>{number(data.targetRemaining)}</b> para el objetivo mensual de <b>{number(data.target)}</b>
          </p>
          <hr />
          {rooms.map((r) => (
            <div className="key-row" key={r.name}>
              <span>
                <i className="dot" style={{ background: r.color }} />
                {r.name}
              </span>
              <b>{r.reservations}</b>
            </div>
          ))}
        </DashboardCard>
        <DashboardCard>
          <p>Facturación</p>
          <div className="big-value revenue">{money(data.revenue)}</div>
          <hr />
          <div className="key-row positive">
            <span>Efectivo</span>
            <b>{money(data.cash)}　{pct(data.cashRate)}</b>
          </div>
          <div className="key-row">
            <span>Fiscal</span>
            <b>{money(data.fiscal)}　{pct(data.fiscalRate)}</b>
          </div>
          <hr />
          <div className="key-row">
            <span>IVA a pagar (21%)</span>
            <b className="negative">{money(data.vat)}</b>
          </div>
          <hr />
          <div className="key-row">
            <span>Ticket promedio</span>
            <b>{money(data.ticket)}</b>
          </div>
          <div className="key-row">
            <span>Pax promedio</span>
            <b>{number(data.pax)}</b>
          </div>
        </DashboardCard>
        <DashboardCard>
          <h3>EVENTOS</h3>
          <div className="big-value">{pct(data.eventRate)}</div>
          <p>del total de reservas ({data.reservations})</p>
          <div className="medium-value">
            {data.events} <small>juegos</small>
          </div>
        </DashboardCard>
        <DashboardCard>
          <h3>CANCELACIONES</h3>
          <div className="big-value negative">{pct(data.cancelRate)}</div>
          <p>de las reservas del mes</p>
          <hr />
          <div className="key-row">
            <span>Canceladas</span>
            <b>{data.canceled}</b>
          </div>
          {[
            ['No show (<24 h)',data.cancellations.noShow],
            ['Canceló con ≥24 h',data.cancellations.early],
            ['Reprogramaciones',data.cancellations.rescheduled],
            ['Sin clasificar',data.cancellations.unknown],
          ].map(([label,value])=>(
            <div className="key-row" key={label} title={label === 'Sin clasificar' ? 'Falta contacto, fecha de cancelación o cobertura de la ventana completa de ±15 días' : 'Mismo email o teléfono; ventana de ±15 días del turno cancelado. La reprogramación tiene prioridad'}>
              <span>{label}</span><b>{number(value)}</b>
            </div>
          ))}
        </DashboardCard>
        <DashboardCard>
          <h3>OCUPACIÓN</h3>
          <div className="big-value" title="Jugadas únicas / turnos habilitados del mismo período. Requiere capturas completas y sin turnos ambiguos">{pct(data.occupancy.rate)}</div>
          <p>de los turnos abiertos del mes, hasta hoy · {data.occupancy.coveredDays}/{data.occupancy.totalDays} días registrados · bloqueados excluidos{data.occupancy.historicalDays ? ' · histórico reconstruido' : ''}</p>
          <hr />
          <div className="key-row">
            <span>Turnos jugados</span>
            <b>{number(data.occupancy.playedSlots)}</b>
          </div>
          <div className="key-row">
            <span>Turnos abiertos</span>
            <b>{number(data.occupancy.openSlots)}</b>
          </div>
        </DashboardCard>
      </div>
    )}
    <div className="summary-bottom">
      <DashboardCard>
        <p>Comparación por sede</p>
        {["Recoleta", "Palermo"].map((s, i) => {
          const total = rooms
            .filter((r) => r.site === s)
            .reduce((a, r) => a + r.reservations, 0);
          return (
            <div className="site-row" key={s}>
              <div>
                <b>
                  <i className={"dot " + (i ? "red" : "teal")} />
                  {s}
                </b>
                <span>
                  {total} reservas ·{" "}
                  {Math.round((total / (data.reservations || 1)) * 100)}%
                </span>
              </div>
              <div className="progress">
                <span
                  style={{
                    width: (total / data.reservations) * 100 + "%",
                    background: i ? "#d93d44" : "#14a68e",
                  }}
                />
              </div>
            </div>
          );
        })}
      </DashboardCard>
      <DashboardCard>
        <p>Comportamiento de clientes</p>
        <div className="behavior-grid">
          {[
            [
              "Clientes nuevos",
              report.clients.behavior[0][1] == null
                ? "—"
                : report.clients.behavior[0][1] + "%",
              "de las reservas",
            ],
            [
              "Día que más compran",
              report.clients.behavior[1][1],
              "de las ventas",
            ],
            [
              "Anticipación más común",
              report.clients.behavior[2][1],
              "de las reservas",
            ],
            [
              "Experiencia más común",
              report.clients.behavior[3][1],
              "de las reservas",
            ],
            [
              "Reservas con niños",
              report.clients.behavior[4][1] == null
                ? "—"
                : report.clients.behavior[4][1] + "%",
              "opción de adaptación",
            ],
            [
              "Grupo más elegido",
              report.clients.behavior[5][1],
              "de las reservas",
            ],
          ].map(([a, b, c], i) => (
            <div
              key={a}
              style={{
                borderColor: [
                  "#d84f89",
                  "#da5425",
                  "#17a98c",
                  "#d7ad14",
                  "#23ad00",
                  "#8761cc",
                ][i],
              }}
            >
              <p>{a}</p>
              <div className="medium-value">{b}</div>
              <p>{c}</p>
            </div>
          ))}
        </div>
      </DashboardCard>
    </div>
  </section>
);
