import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SourceTextModule, SyntheticModule } from "node:vm";

async function setup() {
  const access = new SourceTextModule(
    await readFile(
      new URL("../app/lib/dashboardAccess.js", import.meta.url),
      "utf8",
    ),
  );
  await access.link(() => {
    throw new Error("Unexpected dependency");
  });
  await access.evaluate();
  const auth = {
    async verifyIdToken(token) {
      if (token === "invalid") throw new Error("Invalid token");
      return {
        email:
          token === "denied"
            ? "visitor@example.com"
            : "gamehouse@admin.com",
        auth_time: Math.floor(Date.now() / 1000) - (token === "old" ? 600 : 0),
      };
    },
    async createSessionCookie() {
      return "signed-session";
    },
  };
  const mocks = {
    "next/server": {
      NextResponse: {
        json(body, init) {
          const result = new Response(JSON.stringify(body), init);
          result.cookies = {
            set(name, value, options) {
              result.savedCookie = { name, value, options };
            },
          };
          return result;
        },
      },
    },
    "@/app/lib/firebaseAdmin": { getAdminAuth: () => auth },
    "@/app/lib/dashboardAccess": {
      canAccessDashboard: access.namespace.canAccessDashboard,
    },
    "@/app/lib/dashboardSession": {
      DASHBOARD_SESSION_COOKIE: "gamehouse-dashboard-session",
      DASHBOARD_SESSION_SECONDS: 28800,
    },
  };
  const route = new SourceTextModule(
    await readFile(
      new URL("../app/api/admin/dashboard-session/route.js", import.meta.url),
      "utf8",
    ),
  );
  await route.link(async (name) => {
    const values = mocks[name];
    if (!values) throw new Error("Unexpected dependency: " + name);
    const mockModule = new SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values))
        this.setExport(key, value);
    });
    await mockModule.link(() => {});
    await mockModule.evaluate();
    return mockModule;
  });
  await route.evaluate();
  return route.namespace;
}
const request = (token, origin = "https://gamehouseba.com") =>
  new Request("https://gamehouseba.com/api/admin/dashboard-session", {
    method: "POST",
    headers: { origin, ...(token ? { authorization: "Bearer " + token } : {}) },
  });
test("dashboard session denies missing, invalid, stale and unauthorized credentials", async () => {
  const route = await setup();
  for (const [token, expected] of [
    ["", 401],
    ["invalid", 401],
    ["old", 401],
    ["denied", 403],
  ]) {
    const response = await route.POST(request(token));
    assert.equal(response.status, expected);
    assert.equal(response.savedCookie, undefined);
  }
});
test("dashboard session rejects cross-origin creation and logout", async () => {
  const route = await setup();
  assert.equal(
    (await route.POST(request("valid", "https://other.example"))).status,
    403,
  );
  assert.equal(
    (await route.DELETE(request("valid", "https://other.example"))).status,
    403,
  );
});

test('public dashboard origins work behind a reverse proxy without trusting forwarded headers', async () => {
  const route = await setup();
  const proxied = origin => new Request('http://localhost:3000/api/admin/dashboard-session', {
    method: 'POST',
    headers: {origin, authorization: 'Bearer valid', 'x-forwarded-host': 'attacker.example', 'x-forwarded-proto': 'https'},
  });
  for (const origin of ['https://gamehouseba.com', 'https://www.gamehouseba.com']) {
    assert.equal((await route.POST(proxied(origin))).status, 200);
    assert.equal((await route.DELETE(proxied(origin))).status, 200);
  }
  for (const origin of ['https://attacker.example', 'https://gamehouseba.com.attacker.example', 'http://gamehouseba.com', 'null']) {
    assert.equal((await route.POST(proxied(origin))).status, 403);
    assert.equal((await route.DELETE(proxied(origin))).status, 403);
  }
  assert.equal((await route.POST(new Request('http://localhost:3000/api/admin/dashboard-session', {method:'POST'}))).status, 403);
});
test("authorized login sets an HttpOnly session and logout expires it", async () => {
  const route = await setup();
  const response = await route.POST(request("valid"));
  assert.equal(response.status, 200);
  assert.equal(response.savedCookie.value, "signed-session");
  assert.equal(response.savedCookie.options.httpOnly, true);
  assert.equal(response.savedCookie.options.sameSite, "strict");
  assert.equal(response.savedCookie.options.path, "/");
  assert.equal(response.savedCookie.options.maxAge, 28800);
  assert.equal(
    (await route.DELETE(request("valid"))).savedCookie.options.maxAge,
    0,
  );
});

test('server page guard rejects missing, forged and unauthorized sessions', async () => {
  let cookie;
  const mocks = {
    'server-only': {},
    'next/headers': { cookies: async () => ({ get: () => cookie ? { value: cookie } : undefined }) },
    './firebaseAdmin': { getAdminAuth: () => ({ verifySessionCookie: async (value, checkRevoked) => {
      assert.equal(checkRevoked, true);
      if (value === 'forged') throw new Error('Invalid signature');
      return { email: value === 'denied' ? 'visitor@example.com' : 'gamehouse@admin.com' };
    } }) },
    './dashboardAccess': { canAccessDashboard: email => email === 'gamehouse@admin.com' },
  };
  const guard = new SourceTextModule(await readFile(new URL('../app/lib/dashboardSession.js', import.meta.url), 'utf8'));
  await guard.link(async name => {
    const values = mocks[name];
    assert.ok(values, name);
    const mockModule = new SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value);
    });
    await mockModule.link(() => {}); await mockModule.evaluate(); return mockModule;
  });
  await guard.evaluate();
  for (const value of [undefined, 'forged', 'denied']) {
    cookie=value;
    assert.equal(await guard.namespace.getDashboardUser(), null);
  }
  cookie='valid';
  assert.equal((await guard.namespace.getDashboardUser()).email, 'gamehouse@admin.com');
});


test('dashboard access allows only the designated account, regardless of environment allowlists', async () => {
  const access = new SourceTextModule(await readFile(new URL('../app/lib/dashboardAccess.js', import.meta.url), 'utf8'));
  await access.link(() => { throw new Error('Unexpected dependency'); });
  await access.evaluate();
  const { canAccessDashboard } = access.namespace;
  assert.equal(canAccessDashboard('gamehouse@admin.com'), true);
  assert.equal(canAccessDashboard(' GAMEHOUSE@ADMIN.COM '), true);
  for (const email of ['flucero.gamehouse@gmail.com', 'other@admin.com', 'gamehouse@admin.com.example.org', '', undefined]) {
    assert.equal(canAccessDashboard(email), false);
  }
});

test('staff retains the full report except billing fields at every nesting level', async () => {
  const access = new SourceTextModule(await readFile(new URL('../app/lib/dashboardAccess.js', import.meta.url), 'utf8'));
  await access.link(() => {throw Error('Unexpected dependency');}); await access.evaluate();
  const {canAccessDashboard,canViewDashboardBilling,dashboardReportForUser}=access.namespace;
  assert.equal(canAccessDashboard(' JHONATAN@STAFF.COM '),true);
  assert.equal(canViewDashboardBilling('jhonatan@staff.com'),false);
  const values={reservations:12,revenue:999,cash:999,cashRate:999,fiscal:999,fiscalRate:999,vat:999,ticket:999,paid:999,perPerson:999,revenueGrowth:999,revenueChange:999};
  const report={summary:values,rooms:[values],periodRooms:[values],annual:[values],dailySummaries:[{...values,rooms:[values]}],sitesReport:[values],prices:{amount:125},charts:{revenue:[999],sold:[4]},clients:{groups:['client data']},previousAnnual:[{played:3}],target:143};
  const staff=dashboardReportForUser(report,'jhonatan@staff.com');
  assert.equal(staff.summary.reservations,12);
  assert.equal(JSON.stringify(staff).includes('999'),false);
  assert.equal(staff.prices.amount,125);
  assert.equal(staff.charts.sold[0],4);
  assert.equal(staff.clients.groups[0],'client data');
  assert.equal(staff.previousAnnual[0].played,3);
  assert.equal(staff.periodRooms[0].reservations,12);
  assert.equal(staff.target,143);
  assert.equal(Object.keys(staff).length,Object.keys(report).length);
  assert.equal(dashboardReportForUser(report,'gamehouse@admin.com'),report);
  assert.throws(()=>dashboardReportForUser(report,'visitor@example.com'));
});
