// The seller: an API that charges KRYN for every request.
//
//   GET /weather?city=Madrid
//     -> 402 Payment Required, with a price, a request id and a ticket
//   pay on the blockchain, then repeat the request with two headers:
//     x-request-id: <request id>   (public, it is written on the blockchain)
//     x-ticket:     <ticket>       (private, proves you are the one who asked)
//     -> 200 with the data
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { formatUnits, getAddress, parseUnits, zeroAddress } from 'viem';
import { DECIMALS, KRYON_ADDRESS, chain, kryonAbi, need, publicClient } from './config.mjs';

const SELLER = getAddress(need('SELLER_ADDRESS'));
const PRICE = process.env.PRICE_KRYN || '0.001';
const PRICE_UNITS = parseUnits(PRICE, DECIMALS);
const PORT = Number(process.env.PORT || 4021);
const QUOTE_LIFETIME_MS = 10 * 60 * 1000;

// Prices we have quoted and not delivered yet. A real service would keep these in a database.
const quotes = new Map(); // requestId -> { ticket, city, createdAt, busy }

setInterval(() => {
  const now = Date.now();
  for (const [id, quote] of quotes) if (now - quote.createdAt > QUOTE_LIFETIME_MS) quotes.delete(id);
}, 60 * 1000).unref();

// The product being sold. It is made-up weather, so the demo needs no other service.
function demoWeather(city) {
  const seed = [...city.toLowerCase()].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return {
    city,
    tempC: 4 + (seed % 22),
    sky: ['clear', 'cloudy', 'rain', 'wind'][seed % 4],
    demoData: true,
  };
}

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body, null, 2) + '\n');
}

const short = (id) => `${id.slice(0, 10)}…`;

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method !== 'GET' || url.pathname !== '/weather') {
    return send(res, 404, { error: 'Try GET /weather?city=Madrid' });
  }

  const requestId = req.headers['x-request-id'];

  // Step 1. Nobody has paid yet, so name the price.
  if (!requestId) {
    const id = `0x${randomBytes(32).toString('hex')}`;
    const ticket = randomBytes(16).toString('hex');
    const city = (url.searchParams.get('city') || 'Madrid').slice(0, 60);
    quotes.set(id, { ticket, city, createdAt: Date.now(), busy: false });
    console.log(`402  quoted ${PRICE} KRYN for weather in ${city}  (request ${short(id)})`);
    return send(res, 402, {
      message: 'Payment required',
      price: PRICE,
      token: 'KRYN',
      tokenAddress: KRYON_ADDRESS,
      chainId: chain.id,
      seller: SELLER,
      requestId: id,
      ticket,
      how: 'Call pay(seller, amount, requestId) on the token. Then repeat this request with the headers x-request-id and x-ticket.',
    });
  }

  // Step 2. The caller says it paid. Check our records, then check the blockchain.
  const quote = quotes.get(requestId);
  if (!quote) return send(res, 400, { error: 'Unknown or expired request id. Ask again to get a new price.' });
  if (req.headers['x-ticket'] !== quote.ticket) return send(res, 403, { error: 'Wrong ticket for this request.' });
  if (quote.busy) return send(res, 409, { error: 'This request is already being served.' });

  quote.busy = true;
  try {
    const [payer, seller, amount] = await publicClient.readContract({
      address: KRYON_ADDRESS,
      abi: kryonAbi,
      functionName: 'payments',
      args: [requestId],
    });

    let problem = null;
    if (payer === zeroAddress) problem = 'No payment found for this request yet.';
    else if (getAddress(seller) !== SELLER) problem = 'The payment went to a different seller.';
    else if (amount < PRICE_UNITS) problem = `The payment was too small. The price is ${PRICE} KRYN.`;

    if (problem) {
      quote.busy = false;
      return send(res, 402, { error: problem });
    }

    // Step 3. Paid. Deliver once, then forget the quote so it cannot be used again.
    quotes.delete(requestId);
    console.log(`200  paid ${formatUnits(amount, DECIMALS)} KRYN by ${payer}  (request ${short(requestId)})`);
    return send(res, 200, {
      ...demoWeather(quote.city),
      paid: `${formatUnits(amount, DECIMALS)} KRYN`,
      paidBy: payer,
    });
  } catch (error) {
    quote.busy = false;
    throw error;
  }
}

const server = createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error('Error:', error.shortMessage || error.message);
    if (!res.headersSent) send(res, 500, { error: 'The server could not check the payment. Try again.' });
  });
});

server.listen(PORT, () => {
  console.log(`Kryon paid API listening on http://localhost:${PORT}/weather?city=Madrid`);
  console.log(`Network: ${chain.name}. Seller: ${SELLER}. Price: ${PRICE} KRYN per request.`);
});
