import { DashboardCard, BarChart } from "@/app/dashboard/components";
import { months, money, number, pct } from "../data/dashboard";
import "./dashboardReservations.scss";
import {ReservationProjection} from "./ReservationProjection";
export const DashboardReservations = ({ data, month, year, charts }) => (
  <section id="reservas">
    <div className="section-heading">
      <h2>
        Reservas del mes <small>{months[month]} {year}</small>
      </h2>
    </div>
    <div className="indicator-group blue">
      <h3 className="indicator-title">
        <span>1</span> RESERVAS <small>por día de juego</small>
      </h3>
      <DashboardCard className="highlight">
        <p>
          Cuenta cada reserva por la <b>fecha reservada</b>: el día en que se
          juega.
        </p>
        <div className="reservation-stats">
          <div>
            <h4>HOY</h4>
            <div className="big-value">{number(data.today)}</div>
            <p>
              Promedio <b title="Promedio de los días completos importados">{number(data.dailyAverage)}</b> por día ·{" "}
              <span className={"badge " + (data.todayVariation < 0 ? "negative" : "positive")}>{pct(data.todayVariation)}</span>
            </p>
          </div>
          <div>
            <h4>ACUMULADO DEL MES</h4>
            <div className="big-value">{data.played}</div>
            <p>
              Mes pasado al mismo día: <b>{number(data.previousSameDay)}</b> ·{" "}
              <span className={"badge " + (data.previousVariation < 0 ? "negative" : "positive")}>{pct(data.previousVariation)}</span>
            </p>
          </div>
          <div>
            <h4>PROYECCIÓN DE CIERRE</h4>
            <div className="big-value">{number(data.projection)}</div>
            <p>
              Mes pasado completo: <b>{number(data.previous)}</b> ·{" "}
              <span className={"badge " + (data.projectionGrowth < 0 ? "negative" : "positive")}>{pct(data.projectionGrowth)}</span>
            </p>
          </div>
        </div>
        <ReservationProjection data={data} />
      </DashboardCard>
      <DashboardCard>
        <h3>Comparación mensual · {months[month]} {year - 1} vs. {year}</h3>
        <div className="mini-stats">
          {[
            [year + " (al día)", number(data.played)],
            [(year - 1) + " (mismo día)", number(data.yearAgo)],
            ["Variación", pct(data.yearAgoVariation)],
            [(year - 1) + " mes completo", number(data.yearAgoFull)],
          ].map(([a, b]) => (
            <div key={a}>
              <p>{a}</p>
              <div
                className={
                  "medium-value " + (a === "Variación" ? (data.yearAgoVariation < 0 ? "negative" : "positive") : "")
                }
              >
                {b}
              </div>
            </div>
          ))}
        </div>
        <BarChart
          daily
          showValues
          labels={charts.labels}
          series={[
            { name: String(year), values: charts.daily, color: "#3689e6" },
            { name: String(year - 1), values: charts.previous, color: "#5c5c59" },
          ]}
        />
      </DashboardCard>
      <DashboardCard>
        <h3>Reservas por día de la semana</h3>
        <BarChart
          compact
          labels={["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]}
          series={[
            {
              name: "Jugadas",
              values: charts.weekdays,
              color: "#3689e6",
            },
            {
              name: "Vendidas",
              values: charts.soldWeekdays,
              color: "#dc5422",
            },
          ]}
        />
      </DashboardCard>
    </div>
    <div className="indicator-group orange">
      <h3 className="indicator-title">
        <span>2</span> VENTAS FUTURAS{" "}
        <small>por día en que se hizo la reserva</small>
      </h3>
      <DashboardCard>
        <p>
          Cuenta cada reserva por el <b>día en que se hizo la reserva.</b>
        </p>
        <div className="reservation-stats two">
          <div>
            <h4>HOY</h4>
            <div className="big-value">{number(data.soldToday)}</div>
            <p>
              Promedio <b title="Ventas presentes en los registros importados; puede faltar una reserva con fecha de juego aún no importada">{number(data.soldAverage)}</b> por día ·{" "}
              <span className={"badge " + (data.soldTodayVariation < 0 ? "negative" : "positive")}>{pct(data.soldTodayVariation)}</span>
            </p>
          </div>
          <div>
            <h4>ACUMULADO DEL MES</h4>
            <div className="big-value" title="Reservas futuras activas presentes en la importación">{number(data.future)}</div>
            <p>Ya reservadas y no jugadas: <b>{number(data.future)}</b> este mes · <b>{number(data.futureMonths)}</b> meses siguientes</p>
            <p>
              Mes pasado al mismo día: <b>{number(data.previousFuture)}</b> ·{" "}
              <span className={"badge " + (data.futureVariation < 0 ? "negative" : "positive")}>{pct(data.futureVariation)}</span>
            </p>
          </div>
        </div>
      </DashboardCard>
      <DashboardCard>
        <h3>Jugadas vs. vendidas, día a día</h3>
        <div className="mini-stats">
          {[
            ["Jugadas hoy", data.today],
            ["Vendidas hoy", data.soldToday],
            ["Jugadas en el mes", data.played],
            ["Vendidas en el mes", number(data.sold)],
          ].map(([a, b]) => (
            <div key={a}>
              <p>{a}</p>
              <div className="medium-value">{b}</div>
            </div>
          ))}
        </div>
        <BarChart
          daily
          showValues
          labels={charts.labels}
          series={[
            { name: "Jugadas", values: charts.daily, color: "#3689e6" },
            { name: "Vendidas", values: charts.sold, color: "#dc5422" },
          ]}
        />
      </DashboardCard>
    </div>
    <div className="indicator-group gray">
      <h3 className="indicator-title">
        <span>3</span> OTROS INDICADORES
      </h3>
      <div className="two-columns">
        <DashboardCard>
          <p>Ticket promedio</p>
          <div className="big-value">{money(data.ticket)}</div>
          <p>
            <b>{money(data.perPerson)}</b> por persona
          </p>
          <p>
            Pax promedio <b>{number(data.pax)}</b>
          </p>
        </DashboardCard>
        <DashboardCard>
          <p>Cancelaciones</p>
          <div className="big-value">{pct(data.cancelRate)}</div>
          <p>Cantidad <b>{number(data.canceled)}</b></p>
          {[
            ['Recuperadas', data.cancellations.recovered],
            ['No show (<24 h)', data.cancellations.noShow],
            ['Canceló con ≥24 h', data.cancellations.early],
            ['Reprogramaciones', data.cancellations.rescheduled],
            ['Sin clasificar', data.cancellations.unknown],
          ].map(([label,value])=><p key={label} title={label === 'Recuperadas' ? 'Turnos únicos con otra reserva activa en la misma sala y horario, creada después de cancelar. Indicador adicional; puede coincidir con otras categorías. Porcentaje sobre el total de canceladas.' : 'Porcentaje sobre el total de canceladas'}>{label}: <b className={label === 'Recuperadas' ? 'positive' : undefined}>{number(value)} ({pct(data.canceled ? Math.round(value / data.canceled * 100) : 0)})</b></p>)}
        </DashboardCard>
      </div>
    </div>
  </section>
);
