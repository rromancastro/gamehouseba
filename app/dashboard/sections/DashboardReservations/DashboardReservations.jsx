import {CancellationBreakdown} from '@/app/dashboard/components/CancellationBreakdown/CancellationBreakdown';
import { DashboardCard, BarChart, DailySalesChart, WeeklySalesChart } from "@/app/dashboard/components";
import { months, money, number, pct } from "../data/dashboard";
import "./dashboardReservations.scss";
import {ReservationProjection} from "./ReservationProjection";
export const DashboardDailySalesComparison = ({data,month,year,charts}) => (
  <section id="reservas-vendidas">
    <div className="section-heading"><h2>Reservas vs. vendidas, día a día <small>{months[month]} {year}</small></h2></div>
    <DashboardCard>
      <div className="mini-stats">
        {[
          ['Reservas hoy',number(data.todayReservations)],
          ['Vendidas hoy',number(data.soldToday)],
          ['Reservas en el mes',number(data.reservations)],
          ['Vendidas en el mes',number(data.sold)],
        ].map(([label,value])=><div key={label}><p>{label}</p><div className="medium-value">{value}</div></div>)}
      </div>
      <DailySalesChart holidays={charts.holidays} reservations={charts.reservations}
        sales={charts.sold} elapsedDays={charts.elapsedDays} year={year} month={month} />
    </DashboardCard>
  </section>
);
export const DashboardReservations = ({ data, month, year, charts, canViewBilling = true }) => (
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
        <h3>Vendidas por semana · {months[month]}</h3>
        <WeeklySalesChart
          weeks={charts.weeks}
        />
      </DashboardCard>
    </div>
    <div className="indicator-group gray">
      <h3 className="indicator-title">
        <span>3</span> OTROS INDICADORES
      </h3>
      <div className="two-columns">
        <DashboardCard>
          {canViewBilling && <><p>Ticket promedio</p>
          <div className="big-value">{money(data.ticket)}</div>
          <p>
            <b>{money(data.perPerson)}</b> por persona
          </p></>}
          <p>
            Pax promedio <b>{number(data.pax)}</b>
          </p>
        </DashboardCard>
        <DashboardCard>
          <p>Cancelaciones</p>
          <div className="big-value">{pct(data.cancelRate)}</div>
          <p><b>{number(data.canceled)}</b> Reservas canceladas.</p>
          <CancellationBreakdown data={data.cancellations} total={data.canceled} />
        </DashboardCard>
      </div>
    </div>
  </section>
);
