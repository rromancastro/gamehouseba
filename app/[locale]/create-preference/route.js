import { MercadoPagoConfig, Preference } from "mercadopago";

const client = new MercadoPagoConfig({
  accessToken: process.env.MP_ACCESS_TOKEN,
});

export async function POST(req) {
  try {
    const body = await req.json();

    const preference = new Preference(client);

    const response = await preference.create({
      body: {
        items: [
          {
            title: body.title,
            quantity: 1,
            unit_price: Number(body.price),
          },
        ],
        back_urls: {
          success: "http://localhost:3000/success",
          failure: "http://localhost:3000/failure",
          pending: "http://localhost:3000/pending",
        },
        payer: {
          email: body.emailCliente,
        },
      },
    });

    return Response.json({
      init_point: response.init_point,
    });

  } catch (error) {
    console.error("ERROR MP:", error);

    return Response.json(
      { error: error.message },
      { status: 500 }
    );
  }
}