import { observedPrices } from './observedPrices.mjs';
import {weeklySales} from './weeklySales.mjs';
import {classifyCustomerHistory, repeatCustomerSummary} from './customerHistory.mjs';
import { classifyCancellations, cancellationTotals, recoveredSlots } from './cancellations.mjs';
import {createOccupancyCalculator} from './occupancy.mjs';
import {buildCapacity} from './capacity.mjs';
import {moneyCents as cents, bookingCashCents, retainedDepositCents} from './billing.mjs';
// Business goal confirmed by the owner on 26 October 2026.
export const MONTHLY_ROOM_TARGET = 143;
export const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];
export const PERIODS = ["Mes", "Año", "Últimos 12 meses", "Todo"];
const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});
export function localParts(utc) {
  const date = new Date(String(utc).replace(" ", "T") + "Z");
  const parts = Object.fromEntries(
    fmt.formatToParts(date).map((p) => [p.type, p.value]),
  );
  return {
    date: parts.year + "-" + parts.month + "-" + parts.day,
    hour: Number(parts.hour),
  };
}
const clean = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export function productVenue(name, id = null) {
  if (id === "recoleta") return "Recoleta";
  if (id === "palermo") return "Palermo";
  const value = clean(name);
  if (value.includes("barber")) return "Palermo";
  return [
    "infiltrados",
    "el otro lado",
    "operacion medellin",
    "el guardian de la noche",
    "parana airlines",
    "la gran estafa",
  ].some((n) => value.includes(n))
    ? "Recoleta"
    : "Sin asignar";
}
export const percent = (part, total) =>
  total ? Math.round((part / total) * 100) : null;
export const variation = (current, previous) =>
  current == null || previous == null || previous === 0
    ? null
    : Math.round(((current - previous) / previous) * 100);
// Import ranges may end at the next day's midnight (exclusive).
const rangeEndDate = (run) => localParts(
  new Date(Date.parse(run.range_end_utc.replace(' ', 'T') + 'Z') - 1)
    .toISOString().slice(0, 23).replace('T', ' '),
).date;
function group(rows, key) {
  const counts = new Map();
  for (const row of rows) {
    const value = key(row);
    if (value != null) counts.set(value, (counts.get(value) || 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return [...counts]
    .map(([label, count]) => ({ label, count, value: percent(count, total) }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
const dayIndex = (date) => (new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7;
const weekdays = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
];
function hasAdultsConfirmation(value) {
  let options = value;
  if (typeof options === "string") {
    try { options = JSON.parse(options); } catch { return false; }
  }
  return Array.isArray(options) && options.some(option =>
    clean(option.name).includes("todos mayores de 14 anos") && ["si", "yes"].includes(clean(option.value)),
  );
}
function distribution(rows,customerHistory) {
  const weekendCounts = ['date', 'created'].map(key => {
    const weekend = rows.filter(r => dayIndex(r[key]) >= 4).length;
    return { weekend, weekday: rows.length - weekend };
  });
  const days = group(rows, (r) => weekdays[dayIndex(r.created)]);
  const playDays = group(rows, (r) => weekdays[dayIndex(r.date)]);
  const hours = group(rows, (r) =>
    r.createdHour < 6
      ? "Madrugada (0–6 h)"
      : r.createdHour < 12
        ? "Mañana (6–12 h)"
        : r.createdHour < 15
          ? "Mediodía (12–15 h)"
          : r.createdHour < 19
            ? "Tarde (15–19 h)"
            : "Noche (19–24 h)",
  );
  const experience = group(rows, (r) => r.experience || "Sin informar");
  const first = group(rows, r => customerHistory.get(r) || 'Sin contacto');
  const lead = group(rows, (r) => {
    const days = Math.floor(
      (Date.parse(r.date + "T00:00Z") - Date.parse(r.created + "T00:00Z")) /
        86400000,
    );
    return days < 0
      ? "Fecha posterior al juego"
      : days === 0
        ? "Mismo día"
        : days <= 2
          ? "1–2 días"
          : days <= 7
            ? "3–7 días"
            : days <= 14
              ? "8–14 días"
              : "15+ días";
  });
  const sizes = group(rows, (r) => r.participants_count + " pax");
  const adapted = group(rows, (r) =>
    r.adapted_for_children == null
      ? "Sin informar"
      : r.adapted_for_children
        ? "Con adaptación"
        : "Sin adaptación",
  );
  const promos = group(rows, (r) => r.promotion_name || "Sin promoción");
  const tuesdays = group(
    rows.filter((r) => dayIndex(r.date) === 1),
    (r) =>
      clean(r.promotion_name).includes("martes")
        ? "Con PROMO MARTES"
        : "Sin PROMO MARTES",
  );
  return {
    repeatCustomers: repeatCustomerSummary(rows, customerHistory),
    groups: [
      ["Dia en el que mas se vende", days, "#dc5422"],
      ["Día que más juegan", playDays, "#3689e6"],
      ["Horario en que más compran", hours, "#d74c86"],
      ["Nuevos vs. recurrentes", first],
      ["Tamaño de grupo", sizes],
      ["Anticipación de la reserva", lead],
      ["Experiencia previa", experience],
      ["Adaptación para niños", adapted],
      ["Promociones", promos],
      ["Reservas del martes con PROMO MARTES", tuesdays],
    ],
    behavior: [
      [
        "Nuevos",
        first.find((r) => r.label === "Nuevos")?.value ?? (first.some(r=>r.label==='Recurrentes') ? 0 : null),
        "%",
      ],
      ["Dia en el que mas se vende", days[0]?.label ?? "—", ""],
      ["Anticipación más común", lead[0]?.label ?? "—", ""],
      ["Experiencia más común", experience[0]?.label ?? "—", ""],
      [
        "Con adaptación infantil",
        adapted.find((r) => r.label === "Con adaptación")?.value ?? null,
        "%",
      ],
      ["Grupo más elegido", sizes[0]?.label ?? "—", ""],
    ],
    weekend: weekendCounts.map(counts => percent(counts.weekend, counts.weekend + counts.weekday)),
    weekendCounts,
  };
}
function aggregate(rows, now, {includeScheduled = false} = {}) {
  const active = rows.filter(
    (r) => !r.canceled && r.accepted !== 0 && r.accepted !== false,
  );
  const played = active.filter((r) => !r.no_show && r.start_time_utc <= now);
  const billing = active.filter(r=>r.no_show || includeScheduled || r.start_time_utc <= now);
  const gross = billing.map((r) => r.no_show ? retainedDepositCents(r) : r.gross);
  const paid = billing.map((r,i) => r.no_show ? gross[i] : r.paid);
  const sum = (values) =>
    values.some((v) => v == null)
      ? null
      : values.reduce((a, b) => a + b, 0) / 100;
  const games = billing.filter(r=>!r.no_show);
  const gameGross = games.map(r=>r.gross);
  const pax = games.reduce((a, r) => a + r.participants_count, 0);
  const cashAmounts = billing.map((r,i)=>r.no_show ? (gross[i] == null ? null : 0) : bookingCashCents(r));
  const cash = sum(cashAmounts);
  const revenue = sum(gross);
  const fiscalCents = revenue == null || cash == null ? null : Math.round(revenue * 100) - Math.round(cash * 100);
  const fiscal = fiscalCents == null ? null : fiscalCents / 100;
  return {
    total: rows.length,
    reservations: active.length,
    played: played.length,
    canceled: rows.filter((r) => r.canceled).length,
    cancelRate: percent(rows.filter((r) => r.canceled).length, rows.length),
    noShow: active.filter((r) => r.no_show).length,
    revenue,
    billingPending: cashAmounts.filter((value,index) => value == null && (billing[index].no_show || billing[index].gross != null)).length,
    cash,
    fiscal,
    cashRate: revenue == null || cash == null ? null : percent(cash, revenue),
    fiscalRate: revenue == null || fiscal == null ? null : percent(fiscal, revenue),
    vat: fiscalCents == null ? null : Math.round(fiscalCents * 21 / 121) / 100,
    paid: sum(paid),
    pax: games.length ? pax / games.length : null,
    ticket:
      games.length && sum(gameGross) != null ? sum(gameGross) / games.length : null,
    perPerson: pax && sum(gameGross) != null ? sum(gameGross) / pax : null,
    events: active.filter((r) => r.is_event).length,
    eventRate: percent(active.filter((r) => r.is_event).length, active.length),
  };
}
export function buildDashboardReport({
  rows,
  runs,
  products,
  slotSnapshots = [],
  monthlyRoomTarget = MONTHLY_ROOM_TARGET,
  dataUpdatedAt = null,
  query = {},
  now = new Date(),
}) {
  const months = [
    ...new Set(
      runs.flatMap((run) => {
        const a = localParts(run.range_start_utc).date.slice(0, 7),
          b = rangeEndDate(run).slice(0, 7);
        const result = [];
        for (let cursor = a; cursor <= b;) {
          result.push(cursor);
          const [y, m] = cursor.split("-").map(Number);
          cursor = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
        }
        return result;
      }),
    ),
  ].sort();
  for (const row of rows) {
    const key = localParts(row.start_time_utc).date.slice(0, 7);
    if (!months.includes(key)) months.push(key);
  }
  months.sort();
  const currentMonth = localParts(
    now.toISOString().slice(0, 23).replace("T", " "),
  ).date.slice(0, 7);
  const month = months.includes(query.month)
    ? query.month
    : months.includes(currentMonth)
      ? currentMonth
      : months.at(-1) || currentMonth;
  const sites = [
    "Todas las sedes",
    "Recoleta",
    "Palermo",
    ...(products.some(
      (p) => productVenue(p.product_name, p.venue_id) === "Sin asignar",
    )
      ? ["Sin asignar"]
      : []),
  ];
  const site = sites.includes(query.site) ? query.site : sites[0];
  const roomPeriod = PERIODS.includes(query.roomPeriod)
      ? query.roomPeriod
      : "Mes",
    clientPeriod = [...PERIODS, "Últimos 6 meses"].includes(query.clientPeriod)
      ? query.clientPeriod
      : "Últimos 6 meses";
  const nowUtc = now.toISOString().slice(0, 23).replace("T", " ");
  const today = localParts(nowUtc).date;
  const enriched = rows.map((r) => {
    const start = localParts(r.start_time_utc),
      created = localParts(r.creation_time_utc);
    const product = products.find((p) => p.product_id === r.product_id);
    return {
      ...r,
      adapted_for_children: r.adapted_for_children ?? (hasAdultsConfirmation(r.booking_options) ? false : null),
      date: start.date,
      created: created.date,
      createdHour: created.hour,
      site: productVenue(r.product_name, product?.venue_id),
      gross: cents(r.total_gross),
      paid: cents(r.total_paid),
    };
  });
  const scoped = enriched.filter((r) => site === sites[0] || r.site === site);
  const calculateOccupancy = createOccupancyCalculator({snapshots:slotSnapshots,bookings:scoped});
  const selected = scoped.filter((r) => r.date.startsWith(month));
  const active = selected.filter(
    (r) => !r.canceled && r.accepted !== 0 && r.accepted !== false,
  );
  const coverageIntervals = runs.map(r=>[localParts(r.range_start_utc).date,rangeEndDate(r)]);
  const covered = date => coverageIntervals.some(([from,to])=>from<=date && to>=date);
  // Daily room summaries reuse the same monthly occupancy. Keep this cache
  // local to the report so filters, revisions and the current time stay fresh.
  const occupancyCache = new Map();
  const occupancyFor = (period='Mes',id=null) => {
    const cacheKey = JSON.stringify([period,id]);
    if (occupancyCache.has(cacheKey)) return occupancyCache.get(cacheKey);
    const from=period==='Todo'?(months[0]||month)+'-01':period==='Año'?year+'-01-01':period==='Últimos 12 meses'?new Date(Date.UTC(year,monthNumber-12,1)).toISOString().slice(0,10):month+'-01';
    const to=period==='Todo'?today:period==='Año'?year+'-12-31':month+'-31';
    // Calendar end is clamped before passing it to the occupancy calculator.
    const last=period==='Mes'||period==='Últimos 12 meses'?new Date(Date.UTC(year,monthNumber,0)).toISOString().slice(0,10):to;
    const productIds=products.filter(p=>(!id||p.product_id===id)&&(site===sites[0]||productVenue(p.product_name,p.venue_id)===site)).map(p=>p.product_id);
    const result = calculateOccupancy({snapshots:slotSnapshots,bookings:scoped,productIds,from,to:last,nowUtc,bookingCovered:covered,includeWholeDay:true});
    occupancyCache.set(cacheKey,result);
    return result;
  };
  const cancellationClasses = classifyCancellations(enriched,covered);
  const recovery = recoveredSlots(enriched);
  const [year, monthNumber] = month.split("-").map(Number);
  const countDays = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const dates = Array.from(
    { length: countDays },
    (_, i) => month + "-" + String(i + 1).padStart(2, "0"),
  );
  const coveredDates = dates.filter(covered);
  const cutoff = coveredDates.filter(d => d <= today).at(-1) || null;
  const cutoffDay = cutoff ? Number(cutoff.slice(-2)) : 0;
  const eligible = r => !r.canceled && r.accepted !== 0 && r.accepted !== false && !r.no_show;
  const previousMonthKey = new Date(Date.UTC(year, monthNumber - 2, 1)).toISOString().slice(0, 7);
  const previousYearKey = (year - 1) + month.slice(4);
  const monthDates = key => Array.from({length: new Date(Date.UTC(Number(key.slice(0,4)), Number(key.slice(5)), 0)).getUTCDate()}, (_,i) => key + '-' + String(i+1).padStart(2,'0'));
  const countThrough = (key, day = 31) => {
    const required = monthDates(key).filter(d => Number(d.slice(-2)) <= day);
    if (!required.length || !required.every(covered)) return null;
    return scoped.filter(r => eligible(r) && required.includes(r.date) && r.start_time_utc <= nowUtc).length;
  };
  // Monthly billing includes every active booking in the selected month,
  // including future reservations that have not been played yet.
  const summary = aggregate(selected, nowUtc, {includeScheduled:true});
  summary.reservationsThroughToday = active.filter(r => r.date === today || (r.date < today && !r.no_show)).length;
  summary.occupancy = occupancyFor();
  summary.cancellations = cancellationTotals(selected,cancellationClasses,recovery);
  summary.previous = countThrough(previousMonthKey);
  summary.previousSameDay = cutoff ? countThrough(previousMonthKey, cutoffDay) : null;
  summary.yearAgo = cutoff ? countThrough(previousYearKey, cutoffDay) : null;
  summary.yearAgoFull = countThrough(previousYearKey);
  summary.yearAgoVariation = variation(summary.played, summary.yearAgo);
  summary.previousVariation = variation(summary.played, summary.previousSameDay);
  summary.reservationsThroughTodayVariation = variation(summary.reservationsThroughToday, summary.previousSameDay);
  const soldRows = scoped.filter(r => !r.canceled && r.accepted !== 0 && r.accepted !== false && r.created.startsWith(month));
  summary.sold = soldRows.filter(r => r.creation_time_utc <= nowUtc).length;
  summary.soldToday = today.startsWith(month)
    ? soldRows.filter(r => r.created === today).length : null;
  summary.today = covered(today)
    ? active.filter(
        (r) => r.date === today && !r.no_show && r.start_time_utc <= nowUtc,
      ).length
    : null;
  summary.todayReservations = covered(today)
    ? active.filter(r => r.date === today).length
    : null;
  const fullDays = dates.filter(d => covered(d) && d < today);
  const contiguous = fullDays.every((d,i) => d === dates[i]);
  const observedThrough = list => aggregate(list.filter(r => eligible(r) && r.start_time_utc <= nowUtc),nowUtc);
  const metrics = (list, matches = () => true) => {
    const actual = aggregate(list,nowUtc);
    const completed = observedThrough(list.filter(r => fullDays.includes(r.date)));
    const average = fullDays.length && contiguous ? completed.played / fullDays.length : null;
    const reserved = list.filter(r => eligible(r) && r.start_time_utc > nowUtc).length;
    const complete = dates.every(covered) && month < currentMonth;
    const projection = complete ? actual.played : month === currentMonth && average != null
      ? Math.max(actual.played + reserved,Math.round(average * countDays)) : null;
    const projectedRevenue = projection == null ? null : complete ? actual.revenue
      : completed.played && completed.revenue != null ? Math.round(projection * completed.revenue / completed.played) : null;
    const previousRows = scoped.filter(r => matches(r) && r.date.startsWith(previousMonthKey));
    const previous = monthDates(previousMonthKey).every(covered) ? aggregate(previousRows,nowUtc) : null;
    const previousMatched = cutoff && monthDates(previousMonthKey).filter(d => Number(d.slice(-2)) <= cutoffDay).every(covered)
      ? observedThrough(previousRows.filter(r => Number(r.date.slice(-2)) <= cutoffDay)).played : null;
    return {
      projection, projectionRevenue:projectedRevenue, futureReserved:reserved, dailyAverage:average,
      growth: variation(actual.played,previousMatched),
      projectionGrowth: variation(projection,previous?.played),
      revenueChange:projectedRevenue == null || previous?.revenue == null ? null : projectedRevenue-previous.revenue,
      revenueGrowth:variation(projectedRevenue,previous?.revenue),
    };
  };
  Object.assign(summary,metrics(selected));
  summary.roomCount = new Set(selected.map(r => r.product_id)).size;
  summary.perRoom = summary.roomCount ? summary.played / summary.roomCount : null;
  summary.target = monthlyRoomTarget;
  summary.targetProgress = summary.perRoom == null ? null : percent(summary.perRoom,monthlyRoomTarget);
  summary.targetRemaining = summary.perRoom == null ? null : Math.max(0,monthlyRoomTarget-summary.perRoom);
  summary.todayVariation = variation(summary.today,summary.dailyAverage);
  summary.todayReservationsVariation = variation(summary.todayReservations,summary.dailyAverage);
  const knownSales = soldRows.filter(r => fullDays.includes(r.created));
  summary.soldAverage = fullDays.length && contiguous ? knownSales.length / fullDays.length : null;
  summary.soldTodayVariation = variation(summary.soldToday,summary.soldAverage);
  summary.soldProjection = month < currentMonth ? summary.sold : month === currentMonth && summary.soldAverage != null
    ? Math.max(summary.sold,Math.round(summary.soldAverage*countDays)) : null;
  summary.future = active.filter(r => r.start_time_utc > nowUtc).length;
  summary.futureMonths = scoped.filter(r => eligible(r) && r.start_time_utc > nowUtc && r.date.slice(0,7) > month).length;
  const lastMonthCutoff = Number(previousMonthKey.slice(0,4));
  const previousCutoff = previousMonthKey + '-' + String(Math.min(cutoffDay || 1,new Date(Date.UTC(lastMonthCutoff,Number(previousMonthKey.slice(5)),0)).getUTCDate())).padStart(2,'0');
  const localTime = new Intl.DateTimeFormat('en-GB',{timeZone:'America/Argentina/Buenos_Aires',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(now);
  const previousAsOf = new Date(previousCutoff+'T'+(month === currentMonth && cutoff === today ? localTime : '23:59:59')+'-03:00').toISOString().slice(0,23).replace('T',' ');
  const previousSales=scoped.filter(r=>!r.canceled&&r.accepted!==0&&r.accepted!==false&&r.created.startsWith(previousMonthKey));
  summary.previousSold = monthDates(previousMonthKey).every(covered) ? previousSales.filter(r=>r.creation_time_utc<=previousAsOf).length : null;
  summary.previousSoldFull = monthDates(previousMonthKey).every(covered) ? previousSales.length : null;
  summary.soldVariation = variation(summary.sold,summary.previousSold);
  summary.soldProjectionGrowth = variation(summary.soldProjection,summary.previousSoldFull);
  // Compare scheduled remainder as-of the same day, excluding later-created bookings.
  summary.previousFuture = cutoff && monthDates(previousMonthKey).every(covered)
    ? scoped.filter(r => eligible(r) && r.date.startsWith(previousMonthKey) && r.start_time_utc > previousAsOf && r.creation_time_utc <= previousAsOf).length : null;
  summary.futureVariation = variation(summary.future,summary.previousFuture);
  const periodRows = (period) =>
    scoped.filter(
      (r) =>
        period === "Todo" ||
        (period === "Mes"
          ? r.date.startsWith(month)
          : period === "Año"
            ? r.date.startsWith(String(year))
            : r.date >=
                new Date(Date.UTC(year, monthNumber - (period === "Últimos 6 meses" ? 6 : 12), 1))
                  .toISOString()
                  .slice(0, 10) && r.date < month + "-32"),
    );
  const palette = [
    "#f68b1e",
    "#927268",
    "#dc59a6",
    "#20a59d",
    "#dfb71b",
    "#a05bd1",
    "#3b70e3",
  ];
  const roomMetrics = new Map();
  const metricsForRoom = id => {
    if (!roomMetrics.has(id)) roomMetrics.set(id, metrics(selected.filter(r => r.product_id === id), r => r.product_id === id));
    return roomMetrics.get(id);
  };
  const roomList = (list,period='Mes') =>
    products
      .filter(
        (p) =>
          site === sites[0] ||
          productVenue(p.product_name, p.venue_id) === site,
      )
      .map((p, i) => {
        const records = list.filter((r) => r.product_id === p.product_id);
        const values = aggregate(records, nowUtc);
        const occupancyDetails = occupancyFor(period,p.product_id);
        const known = records.filter(
          (r) =>
            !r.canceled &&
            r.accepted !== 0 &&
            r.accepted !== false &&
            r.adapted_for_children != null,
        );
        return {
          id: p.product_id,
          name: p.product_name,
          site: productVenue(p.product_name, p.venue_id),
          ...values,
          ...metricsForRoom(p.product_id),
          occupancy:occupancyDetails.rate,
          occupancyDetails,
          cancel: values.cancelRate,
          kids: percent(
            known.filter((r) => r.adapted_for_children).length,
            known.length,
          ),
          color:
            palette[
              Math.max(
                0,
                [
                  "el otro lado",
                  "parana airlines",
                  "the barber shop",
                  "infiltrados",
                  "operacion medellin",
                  "la gran estafa",
                  "el guardian de la noche",
                ].findIndex((name) => clean(p.product_name).includes(name)),
              )
            ],
        };
      })
      .filter((r) => r.total > 0)
      .sort(
        (a, b) =>
          b.reservations - a.reservations || a.name.localeCompare(b.name),
      );
  const yearly = Array.from({ length: 12 }, (_, i) => {
    const key = year + "-" + String(i + 1).padStart(2, "0");
    const records = scoped.filter((r) => r.date.startsWith(key));
    const values = aggregate(records, nowUtc);
    const rooms = new Set(records.filter(eligible).map(r => r.product_id)).size;
    return { month: MONTHS[i], key, hasData: months.includes(key), rooms, perRoom: rooms ? values.played / rooms : null, ...values };
  });
  const previousAnnual = Array.from({length:12}, (_,i) => {
    const key = (year - 1) + '-' + String(i+1).padStart(2,'0');
    const records = scoped.filter(r => r.date.startsWith(key));
    const rooms = new Set(records.filter(eligible).map(r => r.product_id)).size;
    const played = countThrough(key);
    const comparedPlayed = i < monthNumber - 1 ? played : i === monthNumber - 1 && cutoff ? countThrough(key, cutoffDay) : null;
    const events = monthDates(key).every(covered) ? records.filter(r => eligible(r) && r.is_event).length : null;
    const comparedEvents = i < monthNumber - 1 ? events : i === monthNumber - 1 && cutoff && monthDates(key).filter(d => Number(d.slice(-2)) <= cutoffDay).every(covered) ? records.filter(r => eligible(r) && r.is_event && Number(r.date.slice(-2)) <= cutoffDay).length : null;
    return {key,played,comparedPlayed,events,comparedEvents,rooms: played == null ? null : rooms,perRoom: rooms && comparedPlayed != null ? comparedPlayed / rooms : null};
  });
  const yearToDateRows = scoped.filter(r => r.date.startsWith(String(year)) && cutoff && r.date <= cutoff);
  const previousYtd = previousAnnual.slice(0,monthNumber);
  const sumKnown = values => values.some(v => v == null) ? null : values.reduce((a,b) => a+b,0);
  const yearPrevious = sumKnown(previousYtd.map(r => r.comparedPlayed));
  const eventsPrevious = sumKnown(previousYtd.map(r => r.comparedEvents));
  const currentYearKnown = yearly.slice(0,monthNumber).every((r,i) => monthDates(r.key).filter(d => i < monthNumber-1 || Number(d.slice(-2)) <= cutoffDay).every(covered));
  const equivalentRoomMonths = yearly.slice(0,monthNumber).reduce((sum,r,i) => sum+r.rooms*(i === monthNumber-1 ? cutoffDay/countDays : 1),0);
  const previousRoomMonths = previousYtd.reduce((sum,r,i) => sum+(r.rooms||0)*(i === monthNumber-1 ? Math.min(cutoffDay,monthDates(r.key).length)/monthDates(r.key).length : 1),0);
  const yearPerRoom = currentYearKnown && equivalentRoomMonths ? aggregate(yearToDateRows,nowUtc).played / equivalentRoomMonths : null;
  const previousPerRoom = yearPrevious != null && previousRoomMonths ? yearPrevious / previousRoomMonths : null;
  const clientRows = periodRows(clientPeriod).filter(
    (r) => !r.canceled && r.accepted !== 0 && r.accepted !== false,
  );
  const customerHistory=classifyCustomerHistory(enriched);
  const clients = distribution(clientRows,customerHistory);
  const monthRooms=roomList(selected);
  const ranges = runs
    .filter(
      (r) =>
        localParts(r.range_start_utc).date.slice(0, 7) <= month &&
        rangeEndDate(r).slice(0, 7) >= month,
    )
    .map((r) => ({
      from: localParts(r.range_start_utc).date,
      to: rangeEndDate(r),
    }));
  return {
    filters: { month, site, roomPeriod, clientPeriod },
    months,
    sites,
    monthLabel: MONTHS[monthNumber - 1] + " " + year,
    year,
    coverage: {
      days: coveredDates.length,
      totalDays: countDays,
      ranges,
      complete: coveredDates.length === countDays,
      lastSync:
        [dataUpdatedAt, ...runs.map((r) => r.finished_at_utc)]
          .filter(Boolean)
          .sort()
          .at(-1) || null,
    },
    summary,
    venueReservationsThroughToday: [...new Set(selected.map(r=>r.site))].map(name=>{
      const reservations=selected.filter(r=>r.site===name&&!r.canceled&&r.accepted!==0&&r.accepted!==false&&(r.date===today||(r.date<today&&!r.no_show))).length;
      const previousKnown=cutoff&&monthDates(previousMonthKey).filter(d=>Number(d.slice(-2))<=cutoffDay).every(covered);
      const previous=previousKnown?scoped.filter(r=>r.site===name&&eligible(r)&&r.date.startsWith(previousMonthKey)&&Number(r.date.slice(-2))<=cutoffDay&&r.start_time_utc<=nowUtc).length:null;
      return {name,reservations,growth:variation(reservations,previous)};
    }),
    defaultSummaryDay: today.startsWith(month) ? today : dates[0],
    dailySummaries: dates.map(date => {
      const records=selected.filter(r=>r.date===date);
      const values=aggregate(records,nowUtc,{includeScheduled:true});
      const dayNumber=Number(date.slice(-2));
      const previousDate=previousMonthKey+'-'+String(dayNumber).padStart(2,'0');
      const previousKnown=monthDates(previousMonthKey).includes(previousDate)&&covered(previousDate);
      const previousValues=previousKnown?aggregate(scoped.filter(r=>r.date===previousDate),nowUtc):null;
      const scheduled=records.filter(eligible);
      const projected=aggregate(scheduled.map(r=>({...r,start_time_utc:r.start_time_utc>nowUtc?nowUtc:r.start_time_utc})),nowUtc);
      const target=monthlyRoomTarget/countDays;
      const perRoom=monthRooms.length?values.played/monthRooms.length:null;
      const productIds=monthRooms.map(r=>r.id);
      const sold=scoped.filter(r=>eligible(r)&&r.created===date).length;
      return {
        date, hasData:covered(date), ...values,
        previous:previousValues?.played??null,
        projection:projected.played,
        revenueChange:projected.revenue==null||previousValues?.revenue==null?null:projected.revenue-previousValues.revenue,
        revenueGrowth:variation(projected.revenue,previousValues?.revenue??null),
        todayReservations:values.reservations,soldToday:covered(date)?sold:null,
        perRoom,target,targetProgress:perRoom==null?null:percent(perRoom,target),targetRemaining:perRoom==null?null:Math.max(0,target-perRoom),
        cancellations:cancellationTotals(records,cancellationClasses,recovery),
        occupancy:calculateOccupancy({snapshots:slotSnapshots,bookings:scoped,productIds,from:date,to:date,nowUtc,bookingCovered:covered}),
        clients:distribution(records.filter(r=>!r.canceled&&r.accepted!==0&&r.accepted!==false),customerHistory),
        rooms:roomList([...records,...scoped.filter(r=>eligible(r)&&r.created===date)]).map(p=>({
          id:p.id,name:p.name,site:p.site,color:p.color,
          sold:covered(date)?scoped.filter(r=>eligible(r)&&r.created===date&&r.product_id===p.id).length:null,
          ...aggregate(records.filter(r=>r.product_id===p.id),nowUtc,{includeScheduled:true}),
        })),
      };
    }),
    capacity:buildCapacity({rooms:monthRooms,calculate:calculateOccupancy,from:month+'-01',to:dates.at(-1),nowUtc,bookingCovered:covered,target:monthlyRoomTarget}),
    rooms: monthRooms,
    periodRooms: roomList(periodRows(roomPeriod),roomPeriod),
    sitesReport: [...new Set(selected.map((r) => r.site))].map((name) => ({
      name,
      ...aggregate(
        selected.filter((r) => r.site === name),
        nowUtc,
      ),
      ...metrics(selected.filter(r => r.site === name),r => r.site === name),
    })),
    annual: yearly,
    previousAnnual,
    yearPrevious,
    yearPerRoom,
    previousPerRoom,
    perRoomVariation: variation(yearPerRoom,previousPerRoom),
    target:monthlyRoomTarget,
    prices:observedPrices(scoped,year),
    eventsPrevious,
    cutoffDay,
    clients,
    charts: {
      weeks:weeklySales({records:scoped,year,month:monthNumber-1,today,nowUtc,coveredDate:covered}),
      elapsedDays: dates.filter(d=>d<=today).length,
      reservations: dates.map(d => {
        const count = active.filter(r=>r.date===d).length;
        return covered(d) || (d > today && count > 0) ? count : null;
      }),
      labels: dates.map((d, i) => i + 1 + "/" + monthNumber),
      daily: dates.map((d) =>
        covered(d)
          ? active.filter(
              (r) => r.date === d && !r.no_show && r.start_time_utc <= nowUtc,
            ).length
          : null,
      ),
      previous: dates.map((d, i) => {
        const date = previousYearKey + '-' + String(i+1).padStart(2,'0');
        return monthDates(previousYearKey).includes(date) && covered(date)
          ? scoped.filter(r => eligible(r) && r.date === date).length : null;
      }),
      sold: dates.map((d) =>
        d <= today
          ? scoped.filter(
              (r) =>
                r.created === d &&
                !r.canceled &&
                r.accepted !== 0 &&
                r.accepted !== false,
            ).length
          : null,
      ),
      weekdays: weekdays.map(
        (_, i) =>
          active.filter(
            (r) =>
              dayIndex(r.date) === i,
          ).length,
      ),
      soldWeekdays: weekdays.map(
        (_, i) => soldRows.filter((r) => r.creation_time_utc <= nowUtc && dayIndex(r.created) === i).length,
      ),
    },
    yearSummary: aggregate(
      yearToDateRows,
      nowUtc,
    ),
  };
}
