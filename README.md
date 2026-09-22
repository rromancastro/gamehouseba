This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Booking funnel analytics

The live booking flow uses `/es/reservar`, `/es/reservar/datos`, and
`/es/reservar/completada` (English: `/en/book`, `/en/book/details`, and
`/en/book/completed`). Native history updates preserve the in-memory form and
support browser back/forward. Reloading or directly opening a later step returns
to room selection because no booking state is stored in the URL or browser storage.

Each valid step emits the GTM data-layer event `booking_step_view`, with
`booking_step` (1–3), `booking_step_name`, and `page_path`. Configure a GTM custom
event trigger and GA4 event tag to record it. Step 3 is emitted only after a
successful booking response; do not treat a direct page view of the completion
URL as proof of a booking. No customer details are included in this event.

## Sass compilation

Next.js compiles Sass automatically during `npm run dev` and `npm run build`.
There is no separate Sass watcher or generated `globals.css` to maintain.

- `app/[locale]/sass/styles.scss` contains shared styles and font declarations.
- `app/[locale]/sass/pages/` contains the Sass entry points imported by each page.
- Keep page-specific partials out of `styles.scss` so they do not load on every route.
- Some pages reuse styles from other sections (room cards, reviews, and venue sections).
  Preserve those imports when updating a page's Sass entry point.


## Bookeo webhooks

Set `BOOKEO_WEBHOOK_URL` to the exact public URL registered with Bookeo, for example
`https://example.com/api/bookeo-webhook`. The exact value is required to validate Bookeo's
HMAC signature. After deploying, register booking and availability invalidation webhooks with:

```bash
npm run bookeo:register-webhooks
```

The command also requires `BOOKEO_API_KEY` and `BOOKEO_SECRET_KEY` in its environment.

## WhatsApp booking confirmations (Hostinger VPS)

The protected route sends the approved WhatsApp template to active Bookeo bookings for
all rooms whose start time is within the next 24 hours, excluding event bookings
(customer names containing `EV#`). The Barber Shop uses its specific confirmation
template; other rooms use `WHATSAPP_TEMPLATE_NAME`. A customer can confirm
or cancel using the template buttons. There is no automatic cancellation when a customer does
not answer.

Configure these server-side environment variables:

```text
CRON_SECRET=
WHATSAPP_AUTOMATION_ENABLED=false
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_TEMPLATE_NAME=
WHATSAPP_TEMPLATE_LANGUAGE=es_AR
WHATSAPP_APP_SECRET=
WHATSAPP_VERIFY_TOKEN=
```

Set `WHATSAPP_AUTOMATION_ENABLED=true` to enable sends and customer-response actions. Any
other value, or an undefined variable, disables the automation without disabling Meta webhook
verification or delivery-status recording. Restart the Next.js process after changing the value.

Register `https://gamehouseba.com/api/whatsapp-webhook` as the Meta webhook URL, using
`WHATSAPP_VERIFY_TOKEN` as its verification token, and subscribe it to the `messages` field.
The template quick-reply button labels or payloads must contain `confirm` and `cancel`,
respectively. Sent messages and answers are recorded in the Firestore collection
`whatsapp-booking-confirmations`, preventing duplicate sends.

On the Hostinger VPS, schedule the route with `crontab -e`. Replace the secret in the example
with the same `CRON_SECRET` configured for the Next.js process:

```cron
*/30 * * * * curl --fail --silent --show-error --max-time 300 -H "Authorization: Bearer REPLACE_WITH_CRON_SECRET" https://gamehouseba.com/api/send-whatsapp-booking-confirmations >> /var/log/gamehouse-whatsapp-cron.log 2>&1
```

The application must be running and accessible through `https://gamehouseba.com`. The cron
output is written to `/var/log/gamehouse-whatsapp-cron.log`; make sure the user that owns the
crontab can write to that file, or change it to a writable path.

## Reservation photos via WhatsApp

The Barber Shop uses a separate approved template with an IMAGE header, no body
variables, and the exact body in `BARBER_PHOTO_MESSAGE` in
`app/lib/bookingPhotoMessage.js`. Its template is `foto_post_visita_barber`
with language code `es_AR`; no additional environment variables are required.
Other rooms continue using `foto_post_visita` (`es_AR`). The local preview does
not change the template body stored in Meta.

Admin, staff and dev panel users can select a JPG/PNG (up to 5 MB) using the reservation's
`+` button, preview it, and explicitly send it. The server uses the existing WhatsApp token
and phone-number ID with the approved `foto_post_visita` template in `es_AR`: image header,
fixed body, no body variables. The preview text must match that approved template.
This manual action is independent of `WHATSAPP_AUTOMATION_ENABLED`.

Photos are uploaded directly to Meta by the server; no public image bucket is required.
The VPS reverse proxy must allow multipart request bodies of at least 6 MB (for Nginx,
check `client_max_body_size`) and allow enough time for media upload and message submission.
If production returns an HTML `413 Request Entity Too Large` page, add or update
`client_max_body_size 6m;` inside the existing HTTPS `server` block for `gamehouseba.com`.
Check that the matching `location` does not override it with a smaller limit. Validate with
`sudo nginx -t`, then reload with `sudo systemctl reload nginx` only if validation succeeds.
This is a VPS configuration change; deploying Next.js alone does not apply it.
The existing signed webhook updates delivery status in `whatsapp-booking-photos`.
Photo records do not change booking confirmations or reservation status.

One successful photo send is allowed per reservation. Explicit upload/API failures and
confirmed delivery failures permit retry. Ambiguous network failures stay locked as
`unknown`; a matching delivery webhook can reconcile them. If no webhook arrives, an
operator must verify the WhatsApp conversation before manually recovering the record.
Do not clear `sending` or `unknown` records without checking whether the message was sent.

Offline regression tests (no real messages):

```bash
node --experimental-vm-modules --test scripts/test-booking-photos.mjs
```

## Bookeo cache cleanup

The existing WhatsApp cron now cleans expired Bookeo cache even when WhatsApp sends
are disabled. Each execution processes up to 20 batches of 450 documents. Subsequent
executions continue any backlog. Refreshed documents and active refresh leases are skipped.

For a separate cache-only schedule, use `/api/cleanup-bookeo-cache` with the same
`Authorization: Bearer CRON_SECRET` header. This endpoint never sends WhatsApp messages.
Do not schedule both routes solely for cache cleanup.

To inspect and then drain expired cache using local Firebase Admin credentials:

```bash
node scripts/cleanup-bookeo-cache.mjs
node scripts/cleanup-bookeo-cache.mjs --delete
```

Only documents with an expired numeric `staleUntil` are selected. Documents without
that field require separate inspection; this cleanup does not scan the entire collection.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
