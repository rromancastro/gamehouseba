import { DashboardCard, BarChart, DailySalesChart, WeeklySalesChart } from "@/app/dashboard/components";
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
            <div className="big-value">{number(data.todayReservations)}</div>
            <p>
              Promedio <b title="Promedio de los días completos importados">{number(data.dailyAverage)}</b> por día ·{" "}
              <span className={"badge " + (data.todayReservationsVariation < 0 ? "negative" : "positive")}>{pct(data.todayReservationsVariation)}</span>
            </p>
          </div>
          <div>
            <h4>ACUMULADO DEL MES</h4>
            <div className="big-value">{number(data.reservationsThroughToday)}</div>
            <p>
              Mes pasado al mismo día: <b>{number(data.previousSameDay)}</b> ·{" "}
              <span className={"badge " + (data.reservationsThroughTodayVariation < 0 ? "negative" : "positive")}>{pct(data.reservationsThroughTodayVariation)}</span>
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
        <h3>Reservas por día de la semana</h3>
        <BarChart
          compact
          labels={["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"]}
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
        <div className="reservation-stats">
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
            <div className="big-value" title="Reservas activas creadas este mes, para cualquier fecha de juego">{number(data.sold)}</div>
            <p>Reservas creadas este mes, sin importar cuándo se juegan</p>
            <p>
              Mes pasado al mismo día: <b>{number(data.previousSold)}</b> ·{" "}
              <span className={"badge " + (data.soldVariation < 0 ? "negative" : "positive")}>{pct(data.soldVariation)}</span>
            </p>
          </div>
          <div>
            <h4>PROYECCIÓN DE CIERRE</h4>
            <div className="big-value" title="Promedio de ventas de los días completos del mes multiplicado por sus días totales; nunca menor al acumulado">{number(data.soldProjection)}</div>
            <p>Según el promedio diario de ventas registradas</p>
            <p>Mes pasado completo: <b>{number(data.previousSoldFull)}</b> · <span className={"badge " + (data.soldProjectionGrowth < 0 ? "negative" : "positive")}>{pct(data.soldProjectionGrowth)}</span></p>
          </div>
        </div>
      </DashboardCard>
      <DashboardCard>
        <h3>Reservas vs. vendidas, día a día</h3>
        <div className="mini-stats">
          {[
            ["Reservas hoy", number(data.todayReservations)],
            ["Vendidas hoy", data.soldToday],
            ["Reservas en el mes", number(data.reservations)],
            ["Vendidas en el mes", number(data.sold)],
          ].map(([a, b]) => (
            <div key={a}>
              <p>{a}</p>
              <div className="medium-value">{b}</div>
            </div>
          ))}
        </div>
        <DailySalesChart
          reservations={charts.reservations.slice(0,charts.elapsedDays)}
          sales={charts.sold.slice(0,charts.elapsedDays)}
          year={year}
          month={month}
        />
      </DashboardCard>
      <DashboardCard>
        <h3>Vendidas por semana · {months[month]}</h3>
        <WeeklySalesChart
          reservations={charts.reservations.slice(0,charts.elapsedDays)}
          sales={charts.sold.slice(0,charts.elapsedDays)}
          year={year}
          month={month}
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
          ].map(([label,value])=><p key={label} title={label === 'Recuperadas' ? 'Turnos únicos con otra reserva activa en la misma sala y horario, creada después de cancelar. Indicador adicional; puede coincidir con otras categorías. Porcentaje sobre el total de canceladas.' : 'Porcentaje sobre el total de canceladas'}>{label}: <b className={label === 'Recuperadas' ? 'positive' : undefined}>{number(value)} ({pct(data.canceled ? Math.round(value / data.canceled * 100) : 0)})</b></p>)}
        </DashboardCard>
      </div>
    </div>
  </section>
);
