import nextEnv from "@next/env";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { openDashboardDatabase } from "../app/lib/dashboard/database.mjs";
import {
  parseBookingPage,
  saveBookingPage,
  utcDate,
} from "../app/lib/dashboard/bookingImport.mjs";
import { requestBookeo } from "../app/lib/bookeoClient.js";

nextEnv.loadEnvConfig(process.cwd());
const args = process.argv.slice(2);
const value = (flag) =>
  args.includes(flag) ? args[args.indexOf(flag) + 1] : null;
const from = value("--from"),
  through = value("--through"),
  resume = value("--resume");
const cacheRoot = new URL("../.cache/bookeo-imports/", import.meta.url);
const throttleFile = new URL("throttle.json", cacheRoot);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const atomicJson = async (file, data) => {
  const temp = new URL(file.href + ".tmp");
  await writeFile(temp, JSON.stringify(data), { mode: 0o600 });
  await rename(temp, file);
};
async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
let connection,
  runId,
  lock = false,
  calls = 0;
try {
  if (
    args.some(
      (arg, i) =>
        i % 2 === 0 && !["--from", "--through", "--resume"].includes(arg),
    ) ||
    args.length % 2
  )
    throw new Error("INVALID_ARGUMENTS");
  if (
    !resume &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(from || "") ||
      !/^\d{4}-\d{2}-\d{2}$/.test(through || ""))
  )
    throw new Error("USE_FROM_AND_THROUGH");
  if (resume && !/^[a-f0-9-]{36}$/.test(resume))
    throw new Error("INVALID_RUN_ID");
  if (!process.env.BOOKEO_API_KEY || !process.env.BOOKEO_SECRET_KEY)
    throw new Error("MISSING_BOOKEO_CREDENTIALS");
  await mkdir(cacheRoot, { recursive: true, mode: 0o700 });
  connection = await openDashboardDatabase();
  const [[locked]] = await connection.execute(
    "SELECT GET_LOCK(CONCAT(DATABASE(), ':bookeo-import'), 0) AS acquired",
  );
  if (Number(locked.acquired) !== 1)
    throw new Error("ANOTHER_IMPORT_IS_RUNNING");
  lock = true;
  let run;
  if (resume) {
    const [[existing]] = await connection.execute(
      "SELECT * FROM dashboard_import_runs WHERE id=?",
      [resume],
    );
    if (!existing) throw new Error("RUN_NOT_FOUND");
    if (existing.status === "completed")
      throw new Error("RUN_ALREADY_COMPLETED");
    run = existing;
    runId = resume;
  } else {
    const start = new Date(from + "T00:00:00-03:00");
    const end = new Date(
      new Date(through + "T00:00:00-03:00").getTime() + 86400000 - 1,
    );
    if (
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start ||
      end - start > 31 * 86400000
    )
      throw new Error("INVALID_RANGE_MAX_31_DAYS");
    const startUtc = utcDate(start.toISOString(), true),
      endUtc = utcDate(end.toISOString(), true);
    const [[completed]] = await connection.execute(
      "SELECT id FROM dashboard_import_runs WHERE range_start_utc=? AND range_end_utc=? AND status='completed' LIMIT 1",
      [startUtc, endUtc],
    );
    if (completed) throw new Error("RANGE_ALREADY_COMPLETED");
    runId = randomUUID();
    await connection.execute(
      "INSERT INTO dashboard_import_runs (id,range_start_utc,range_end_utc,filter_type,status,started_at_utc,updated_at_utc) VALUES (?,?,?,'startTime','running',UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))",
      [runId, startUtc, endUtc],
    );
    run = {
      range_start_utc: startUtc,
      range_end_utc: endUtc,
      next_page: 1,
      page_navigation_token: null,
    };
  }
  console.log("Importacion: " + runId);
  console.log(
    "Consultas secuenciales; pausa minima 20s; maximo 20 paginas; sin reintentos.",
  );
  const folder = new URL(runId + "/", cacheRoot);
  await mkdir(folder, { recursive: true, mode: 0o700 });
  let page = Number(run.next_page),
    token = run.page_navigation_token;
  for (; page <= 20; page++) {
    const file = new URL("page-" + page + ".json", folder);
    let payload = await readJson(file);
    if (payload)
      console.log("Pagina " + page + ": reutilizando respuesta local.");
    else {
      const throttle = await readJson(throttleFile);
      const remaining = Math.max(
        0,
        Number(throttle?.nextAllowedAt || 0) - Date.now(),
      );
      if (remaining > 60000) throw new Error("BOOKEO_COOLDOWN_ACTIVE");
      if (remaining > 0) {
        console.log("Pausa antes de la siguiente consulta.");
        await wait(remaining);
      }
      const query =
        page === 1
          ? {
              startTime: run.range_start_utc.replace(" ", "T") + "Z",
              endTime: run.range_end_utc.replace(" ", "T") + "Z",
              includeCanceled: true,
              expandCustomer: true,
              expandParticipants: true,
              itemsPerPage: 100,
            }
          : { pageNavigationToken: token, pageNumber: page };
      if (page > 1 && !token) throw new Error("MISSING_PAGE_TOKEN");
      await atomicJson(throttleFile, { nextAllowedAt: Date.now() + 20000 });
      calls++;
      try {
        payload = await requestBookeo("/bookings", {
          query,
          signal: AbortSignal.timeout(30000),
          captureDashboard: false,
        });
      } catch (error) {
        if (error.status === 429)
          await atomicJson(throttleFile, {
            nextAllowedAt:
              Date.now() + Math.max(60, Number(error.retryAfter) || 60) * 1000,
          });
        throw error;
      }
      await atomicJson(file, payload);
    }
    const result = parseBookingPage(payload);
    console.log(
      "Pagina " +
        page +
        "/" +
        result.totalPages +
        ": " +
        result.bookings.length +
        " reservas; total informado: " +
        result.totalItems,
    );
    token = result.token || token;
    const completed = page >= result.totalPages;
    if (!completed && !token) throw new Error("MISSING_PAGE_TOKEN");
    await saveBookingPage(
      connection,
      result.bookings,
      runId,
      page + 1,
      token,
      completed,
    );
    console.log("Pagina " + page + " guardada en MySQL.");
    if (completed) {
      console.log(
        "Importacion completada. Llamadas a Bookeo en esta ejecucion: " + calls,
      );
      break;
    }
    if (page === 20) throw new Error("PAGE_BUDGET_REACHED");
  }
} catch (error) {
  const code = String(
    error.status
      ? "HTTP_" + error.status
      : error.code || error.message || "IMPORT_FAILED",
  ).slice(0, 120);
  console.error(
    "Importacion detenida: " + code + ". No se realizaran mas consultas.",
  );
  if (connection && runId) {
    try {
      await connection.execute(
        "UPDATE dashboard_import_runs SET status='paused',error_code=?,updated_at_utc=UTC_TIMESTAMP(3) WHERE id=? AND status<>'completed'",
        [code, runId],
      );
    } catch {
      console.error("No se pudo actualizar el estado en MySQL.");
    }
    console.log(
      "Para retomar sin repetir paginas guardadas: npm run db:import -- --resume " +
        runId,
    );
  }
  process.exitCode = 1;
} finally {
  if (connection) {
    try {
      if (lock)
        await connection.query(
          "SELECT RELEASE_LOCK(CONCAT(DATABASE(), ':bookeo-import'))",
        );
    } finally {
      await connection.end();
    }
  }
}
