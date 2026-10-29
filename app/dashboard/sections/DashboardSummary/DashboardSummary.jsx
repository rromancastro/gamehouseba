import { DashboardCard, SegmentControl } from "@/app/dashboard/components";
import { money, number, pct } from "../data/dashboard";
import "./dashboardSummary.scss";
import {RoomTargetEditor} from './RoomTargetEditor';
import {DashboardDailySummary,SummaryDayPicker} from './DashboardDailySummary';
export const DashboardSummary = ({
  data:monthlyData,
  rooms:monthlyRooms,
  view,
  setView,
  site,
  report,
  dailySummary,
  setSummaryDay,
}) => {
  const isDaily=view==='Por día';
  const data=monthlyData;
  const rooms=monthlyRooms;
  const clients=report.clients;
  return (
  <section id="resumen">
    <div className="section-heading">
      <h2>
        Resumen <small>{site}</small>
      </h2>
      <div className="summary-view-controls">
      <SegmentControl
        label="Vista de resumen"
        options={["Resumen", "Por día"]}
        value={view}
        onChange={setView}
      />
      {view === 'Por día' && <SummaryDayPicker data={dailySummary} days={report.dailySummaries} onChange={setSummaryDay} />}
      </div>
    </div>
    {isDaily ? <DashboardDailySummary data={dailySummary} /> : <>
      <div className="summary-grid">
        <DashboardCard>
          <p>{isDaily?'Reservas jugadas del día':'Reservas jugadas del mes'}</p>
          <div className="big-value" title="Reservas activas del mes hasta hoy inclusive, sin esperar a que llegue el horario de las de hoy">{number(data.reservationsThroughToday)}</div>
          <p>
            {isDaily?'Mismo día del mes pasado':'Total mes pasado'} <b>{number(data.previous)}</b>
          </p>
          <div className="projection">
            {isDaily?'Jugadas + reservadas del día':'Proyección mes'} <strong>{number(data.projection)}</strong>
          </div>
          <p>{isDaily?'Facturación prevista vs. mismo día del mes pasado':'Facturación adicional vs. mes pasado'}</p>
          <b className={data.revenueChange < 0 ? "negative" : "positive"} title={isDaily?'Facturación de las jugadas y reservas conocidas del día, menos el mismo día del mes pasado':'Facturación proyectada al ritmo de los días completos importados, menos el mes anterior completo'}>
            {money(data.revenueChange)} <span className="badge">{pct(data.revenueGrowth)}</span>
          </b>
          <hr />
          <div className="mini-stats">
            <div>
              <p>{isDaily?'Reservas del día':'Jugadas hoy'}</p>
              <div className="medium-value">{number(data.todayReservations)}</div>
            </div>
            <div>
              <p>{isDaily?'Vendidas ese día':'Vendidas hoy'}</p>
              <div className="medium-value">{number(data.soldToday)}</div>
            </div>
          </div>
        </DashboardCard>
        <DashboardCard className="highlight">
          <p>Promedio reservas por sala</p>
          <RoomTargetEditor target={monthlyData.target} />
          {isDaily&&<p>Objetivo diario proporcional al mensual</p>}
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
            Faltan <b>{number(data.targetRemaining)}</b>{" "}
            <span className={"badge " + (data.targetRemaining > 0 ? "negative" : "positive")}>
              {pct(data.targetRemaining == null ? null : -Math.round(data.targetRemaining / data.target * 100))}
            </span>
          </p>
          <hr />
          {rooms.map((r) => (
            <div className="key-row" key={r.name}>
              <span>
                <i className="dot" style={{ background: r.color }} />
                {r.name}
              </span>
              <b>{number(r.played)}</b>
            </div>
          ))}
        </DashboardCard>
        <DashboardCard>
          <p>Facturación</p>
          <p>{isDaily?'(sobre las reservas jugadas del día seleccionado)':'(sobre las reservas jugadas al dia de la fecha)'}</p>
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
          <p><b>{number(data.canceled)}</b> Reservas canceladas.</p>
          <hr />
          {[
            ['Recuperadas',data.cancellations.recovered],
            ['No show (<24 h)',data.cancellations.noShow],
            ['Canceló con ≥24 h',data.cancellations.early],
            ['Reprogramaciones',data.cancellations.rescheduled],
          ].map(([label,value])=>(
            <div className="key-row" key={label} title={label === 'Recuperadas' ? 'Turnos únicos con otra reserva activa creada después de cancelar, en la misma sala y horario. Porcentaje sobre el total de canceladas; indicador adicional que puede coincidir con otras categorías.' + (data.cancellations.recoveryUnverified ? ` Hay ${data.cancellations.recoveryUnverified} turnos sin fechas suficientes para verificarlo.` : '') : label === 'Sin clasificar' ? 'Falta contacto, fecha de cancelación o cobertura de la ventana completa de ±15 días' : 'Porcentaje sobre el total de canceladas. Mismo email o teléfono; ventana de ±15 días del turno cancelado. La reprogramación tiene prioridad'}>
              <span>{label}</span><b className={label === 'Recuperadas' ? 'positive' : undefined}>{number(value)} ({pct(data.canceled ? Math.round(value / data.canceled * 100) : 0)})</b>
            </div>
          ))}
        </DashboardCard>
        <DashboardCard>
          <h3>OCUPACIÓN</h3>
          <div className="big-value" title="Jugadas únicas / turnos habilitados del mismo período. Requiere capturas completas y sin turnos ambiguos">{pct(data.occupancy.rate)}</div>
          <p>{isDaily?'de los turnos abiertos del día, hasta el momento':'de los turnos abiertos del mes, hasta hoy'}</p>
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
    <div className="summary-bottom">
      <DashboardCard>
        <p>Comparación por sede</p>
        {["Recoleta", "Palermo"].map((s, i) => {
          const siteRooms = rooms.filter((r) => r.site === s);
          const total = report.venueReservationsThroughToday.find(r=>r.name===s)?.reservations || 0;
          const roomCount = siteRooms.length;
          return (
            <div className="site-row" key={s}>
              <div>
                <b>
                  <i className={"dot " + (i ? "red" : "teal")} />
                  {s}
                </b>
                <span>
                  {number(total)} reservas ·{" "}
                  {Math.round((total / (data.reservationsThroughToday || 1)) * 100)}% ·{" "}
                  {number(roomCount ? total / roomCount : null)} por sala ({roomCount} {roomCount === 1 ? "sala" : "salas"})
                </span>
              </div>
              <div className="progress">
                <span
                  style={{
                    width: (total / (data.reservationsThroughToday || 1)) * 100 + "%",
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
              clients.behavior[0][1] == null
                ? "—"
                : clients.behavior[0][1] + "%",
              "de las reservas",
            ],
            [
              "Dia en el que mas se vende",
              clients.behavior[1][1],
              `${pct(clients.groups[0][1][0]?.value)} de las ventas`,
            ],
            [
              "Anticipación más común",
              clients.behavior[2][1],
              `${pct(clients.groups[5][1][0]?.value)} de las reservas`,
            ],
            [
              "Experiencia más común",
              clients.behavior[3][1],
              `${pct(clients.groups[6][1][0]?.value)} de las reservas`,
            ],
            [
              "Reservas con niños",
              clients.behavior[4][1] == null
                ? "—"
                : clients.behavior[4][1] + "%",
              "de las reservas",
            ],
            [
              "Grupo más elegido",
              clients.behavior[5][1],
              `${pct(clients.groups[4][1][0]?.value)} de las reservas`,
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
    </>}
  </section>
);
};
