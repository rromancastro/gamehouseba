import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SourceTextModule, SyntheticModule } from "node:vm";
import { createHmac } from "node:crypto";
async function load(file, mocks) {
  const root = new SourceTextModule(
    await readFile(new URL(file, import.meta.url), "utf8"),
  );
  await root.link(async (name) => {
    const values = mocks[name];
    assert.ok(values, "Missing mock " + name);
    const dependency = new SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values))
        this.setExport(key, value);
    });
    await dependency.link(() => {});
    await dependency.evaluate();
    return dependency;
  });
  await root.evaluate();
  return root.namespace;
}
test('admin slot capture reuses its network/cache response without extra Bookeo calls',async()=>{
 const previousFetch=globalThis.fetch,oldKey=process.env.BOOKEO_API_KEY,oldSecret=process.env.BOOKEO_SECRET_KEY;
 process.env.BOOKEO_API_KEY='test';process.env.BOOKEO_SECRET_KEY='test';
 globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
 let calls=0,authorized=true;const captures=[];
 const payload={info:{totalPages:1,totalItems:1,currentPage:1},data:[{productId:'room',eventId:'slot',startTime:'2026-10-27T11:00:00-03:00',endTime:'2026-10-27T12:00:00-03:00',numSeatsAvailable:4}]};
 globalThis.fetch=async()=>{calls++;return Response.json(payload);};
 try {
  const route=await load('../app/api/bookeo/route.js',{
   '@/app/lib/dashboard/syncOutbox.mjs':{captureBookeoResponse:async()=>0,captureSlotResponse:async(query,data,time)=>{captures.push({query,data,time});return 1;}},
   '@/app/lib/dashboard/scheduleSync':{scheduleDashboardSync:()=>{}},
   '@/app/lib/dashboard/liveBookingSearch.mjs':{overlayBookingSearch:async result=>result},
   '@/app/lib/bookeoCache':{claimBookeoCacheRefresh:async()=>true,ensureBookeoCacheRevisionListener:()=>{},invalidateBookeoCache:async()=>{},readBookeoCache:async()=>null,releaseBookeoCacheRefresh:async()=>{},writeBookeoCache:async()=>{}},
   '@/app/lib/bookeoBookingSnapshots':{saveBookeoBookingSnapshot:async()=>{}},
   '@/app/lib/bookeoApiLogger':{logBookeoApiCall:()=>{}},
   '@/app/lib/bookeoRouteSecurity':{authenticateBookeoAdmin:async()=>authorized?{email:'admin@example.com'}:null,checkBookeoRateLimit:()=>({allowed:true}),checkSharedBookeoRateLimit:async()=>({allowed:true}),rateLimitResponse:()=>Response.json({},{status:429})},
   'next/server':{after:fn=>{void fn();}},
   '@/app/lib/bookingPhone':{getBookingPhoneError:()=>'',normalizeBookingPhone:value=>value},
   '@/app/lib/bookingDeposits':{createBookingDeposit:async()=>{throw Error('Unexpected checkout');},resolvePublicBookingStart:async()=>{throw Error('Unexpected booking');}},
   '@/app/lib/bookingDepositPolicy.mjs':await import('../app/lib/bookingDepositPolicy.mjs'),
   '@/app/lib/bookingDepositConfig.mjs':await import('../app/lib/bookingDepositConfig.mjs'),
  });
  const req=()=>new Request('https://local/api/bookeo?action=slots&mode=backend&startTime=2026-10-27T00:00:00-03:00&endTime=2026-10-27T23:59:59-03:00&itemsPerPage=300');
  assert.equal((await route.GET(req())).status,200);assert.equal(calls,1);
  const legacy=new Request(req().url.replace('&mode=backend',''));
  assert.equal((await route.GET(legacy)).status,200);assert.equal(calls,1);
  const time=captures[0].time;assert.ok(Number.isFinite(time));
  assert.equal((await route.GET(req())).status,200);assert.equal(calls,1);
  assert.ok(captures.every(c=>c.time===time&&c.query.mode==='backend'&&c.data.data.length===1));
  const count=captures.length;authorized=false;assert.equal((await route.GET(req())).status,401);assert.equal(captures.length,count);assert.equal(calls,1);
 } finally {
  globalThis.fetch=previousFetch;globalThis.__GAMEHOUSE_BOOKEO_GET_CACHE__?.clear();
  if(oldKey===undefined)delete process.env.BOOKEO_API_KEY;else process.env.BOOKEO_API_KEY=oldKey;
  if(oldSecret===undefined)delete process.env.BOOKEO_SECRET_KEY;else process.env.BOOKEO_SECRET_KEY=oldSecret;
 }
});
test("shared Bookeo client reuses exactly one existing request and captures its successful payload", async () => {
  const oldFetch = globalThis.fetch,
    oldKey = process.env.BOOKEO_API_KEY,
    oldSecret = process.env.BOOKEO_SECRET_KEY;
  process.env.BOOKEO_API_KEY = "test";
  process.env.BOOKEO_SECRET_KEY = "test";
  let calls = 0,
    captures = 0,
    schedules = 0;
  globalThis.fetch = async () => {
    calls++;
    return Response.json({ bookingNumber: "example" });
  };
  try {
    const client = await load("../app/lib/bookeoClient.js", {
      "./dashboard/syncOutbox.mjs": {
        captureBookeoResponse: async (path, options) => {
          assert.equal(path, "/bookings/example");
          assert.equal(options.payload.bookingNumber, "example");
          captures++;
          return 1;
        },
      },
      "./dashboard/scheduleSync.js": {
        scheduleDashboardSync: () => schedules++,
      },
      "./bookeoApiLogger.js": { logBookeoApiCall: () => {} },
    });
    assert.equal(
      (await client.requestBookeo("/bookings/example")).bookingNumber,
      "example",
    );
    assert.equal(calls, 1);
    assert.equal(captures, 1);
    assert.equal(schedules, 1);
    await client.requestBookeo("/bookings/example", {
      captureDashboard: false,
    });
    assert.equal(calls, 2);
    assert.equal(captures, 1);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.BOOKEO_API_KEY;
    else process.env.BOOKEO_API_KEY = oldKey;
    if (oldSecret === undefined) delete process.env.BOOKEO_SECRET_KEY;
    else process.env.BOOKEO_SECRET_KEY = oldSecret;
  }
});
test('shared Bookeo client identifies unsent requests and actual provider responses without trusting JSON flags', async () => {
  const oldFetch=globalThis.fetch,oldKey=process.env.BOOKEO_API_KEY,oldSecret=process.env.BOOKEO_SECRET_KEY;
  const oldThrottle=globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__;
  const throttle={blockedUntil:Date.now()+60000};globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__=throttle;
  process.env.BOOKEO_API_KEY='test';process.env.BOOKEO_SECRET_KEY='test';
  let calls=0,mode='approved';
  globalThis.fetch=async()=>{
    calls++;
    if(mode==='network')throw Error('Network timeout');
    if(mode==='throttle')return Response.json({message:'Pause',bookeoRequestNotSent:true},{status:429,headers:{'Retry-After':'75'}});
    if(mode==='server')return Response.json({message:'Server failure'},{status:503});
    return Response.json({bookingNumber:'created'},{status:201});
  };
  try {
    const client=await load('../app/lib/bookeoClient.js',{
      './dashboard/syncOutbox.mjs':{captureBookeoResponse:async()=>0},
      './dashboard/scheduleSync.js':{scheduleDashboardSync:()=>{}},
      './bookeoApiLogger.js':{logBookeoApiCall:()=>{}},
    });
    const request=()=>client.requestBookeo('/bookings',{method:'POST',body:{},captureDashboard:false});
    await assert.rejects(request(),error=>error.status===429&&error.bookeoRequestNotSent===true&&!error.bookeoResponseReceived);
    assert.equal(calls,0);
    throttle.blockedUntil=0;
    assert.equal((await request()).bookingNumber,'created');assert.equal(calls,1);
    mode='throttle';
    await assert.rejects(request(),error=>error.status===429&&error.retryAfter===75&&error.bookeoResponseReceived===true&&error.bookeoRequestNotSent===undefined);
    assert.equal(calls,2);
    await assert.rejects(request(),error=>error.bookeoRequestNotSent===true);assert.equal(calls,2);
    throttle.blockedUntil=0;mode='network';
    await assert.rejects(request(),error=>!error.bookeoRequestNotSent&&!error.bookeoResponseReceived);assert.equal(calls,3);
    mode='server';
    await assert.rejects(request(),error=>error.status===503&&error.bookeoResponseReceived===true);assert.equal(calls,4);
  } finally {
    globalThis.fetch=oldFetch;globalThis.__GAMEHOUSE_BOOKEO_THROTTLE__=oldThrottle;
    if(oldKey===undefined)delete process.env.BOOKEO_API_KEY;else process.env.BOOKEO_API_KEY=oldKey;
    if(oldSecret===undefined)delete process.env.BOOKEO_SECRET_KEY;else process.env.BOOKEO_SECRET_KEY=oldSecret;
  }
});

test("webhook only captures signed messages and preserves retry on durable queue failure", async () => {
  const oldSecret = process.env.BOOKEO_SECRET_KEY,
    oldUrl = process.env.BOOKEO_WEBHOOK_URL;
  process.env.BOOKEO_SECRET_KEY = "test-secret";
  delete process.env.BOOKEO_WEBHOOK_URL;
  let captures = 0,
    scheduled = 0,
    fail = false;
  try {
    const route = await load("../app/api/bookeo-webhook/route.js", {
      "node:crypto": {
        createHmac,
        timingSafeEqual: (a, b) => Buffer.compare(a, b) === 0,
      },
      "@/app/lib/dashboard/syncOutbox.mjs": {
        captureBookeoWebhook: async () => {
          captures++;
          if (fail) throw Error("disk unavailable");
          return 1;
        },
      },
      "@/app/lib/dashboard/scheduleSync": {
        scheduleDashboardSync: () => scheduled++,
      },
      "@/app/lib/bookeoBookingSnapshots": {
        processBookeoWebhookMessage: async () => true,
      },
    });
    const body = JSON.stringify({
      item: { bookingNumber: "example" },
      timestamp: new Date().toISOString(),
    });
    const request = (signed) => {
      const timestamp = String(Date.now()),
        messageId = "event-1",
        url = "https://gamehouseba.com/api/bookeo-webhook";
      const signature = createHmac("sha256", "test-secret")
        .update(timestamp + messageId + url + body)
        .digest("hex");
      return new Request(url, {
        method: "POST",
        body,
        headers: {
          "x-bookeo-timestamp": timestamp,
          "x-bookeo-messageid": messageId,
          "x-bookeo-signature": signed ? signature : "bad",
        },
      });
    };
    assert.equal((await route.POST(request(false))).status, 401);
    assert.equal(captures, 0);
    assert.equal((await route.POST(request(true))).status, 200);
    assert.equal(captures, 1);
    assert.equal(scheduled, 1);
    fail = true;
    const originalError = console.error;
    console.error = () => {};
    try {
      assert.equal((await route.POST(request(true))).status, 503);
    } finally {
      console.error = originalError;
    }
  } finally {
    if (oldSecret === undefined) delete process.env.BOOKEO_SECRET_KEY;
    else process.env.BOOKEO_SECRET_KEY = oldSecret;
    if (oldUrl === undefined) delete process.env.BOOKEO_WEBHOOK_URL;
    else process.env.BOOKEO_WEBHOOK_URL = oldUrl;
  }
});
