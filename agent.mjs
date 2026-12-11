// The buyer: a program that pays for what it needs, with no human involved.
//
//   node agent.mjs                                   uses API_URL from .env or the default
//   node agent.mjs "http://localhost:4021/weather?city=Tokyo"
import { createWalletClient, formatEther, formatUnits, getAddress, parseUnits } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { DECIMALS, KRYON_ADDRESS, chain, kryonAbi, need, publicClient, transport } from './config.mjs';

const account = privateKeyToAccount(need('AGENT_PRIVATE_KEY'));
const wallet = createWalletClient({ account, chain, transport });

const API_URL = process.argv[2] || process.env.API_URL || 'http://localhost:4021/weather?city=Madrid';
// The agent refuses to pay more than this for one request.
const MAX_PRICE = process.env.MAX_PRICE_KRYN || '0.01';

const started = Date.now();
const log = (text) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${text}`);
const stop = (text) => {
  console.error(`Stopped: ${text}`);
  process.exit(1);
};
const kryn = (units) => `${formatUnits(units, DECIMALS)} KRYN`;
const read = (functionName, args = []) =>
  publicClient.readContract({ address: KRYON_ADDRESS, abi: kryonAbi, functionName, args });

log(`Agent ${account.address} asks ${API_URL}`);

// 1. Ask for the data.
let response = await fetch(API_URL).catch(() => stop(`Could not reach ${API_URL}. Is the server running?`));
if (response.status !== 402) {
  log(`The API answered ${response.status} without asking for payment:`);
  console.log(await response.text());
  process.exit(0);
}
const quote = await response.json();
log(`API says 402 Payment Required: ${quote.price} ${quote.token}`);

// 2. Decide whether to pay. The agent only pays in Kryon, on its own network, within its limit.
if (getAddress(quote.tokenAddress) !== KRYON_ADDRESS) stop('The API wants a different token.');
if (quote.chainId !== chain.id) stop('The API is on a different network.');
const amount = parseUnits(quote.price, DECIMALS);
if (amount > parseUnits(MAX_PRICE, DECIMALS)) stop(`The price is above my limit of ${MAX_PRICE} KRYN.`);

const fee = amount / 100n;
const [balance, gasMoney] = await Promise.all([
  read('balanceOf', [account.address]),
  publicClient.getBalance({ address: account.address }),
]);
if (balance < amount + fee) stop(`Not enough KRYN. I have ${kryn(balance)} and need ${kryn(amount + fee)}.`);
if (gasMoney === 0n) stop('No ETH for network fees. Send a little test ETH to the agent address.');

// 3. Pay on the blockchain.
const hash = await wallet.writeContract({
  address: KRYON_ADDRESS,
  abi: kryonAbi,
  functionName: 'pay',
  args: [quote.seller, amount, quote.requestId],
});
log(`Payment sent: ${hash}`);
const receipt = await publicClient.waitForTransactionReceipt({ hash });
if (receipt.status !== 'success') stop('The payment transaction failed.');
log(`Payment confirmed in block ${receipt.blockNumber}. Paid ${kryn(amount)}, burned ${kryn(fee)}.`);

// 4. Ask again, this time with proof.
response = await fetch(API_URL, {
  headers: { 'x-request-id': quote.requestId, 'x-ticket': quote.ticket },
}).catch(() =>
  stop(
    `I paid, but the API stopped answering. The payment is safe on the blockchain (request ${quote.requestId}). ` +
      'Start the server again and ask for a new price.',
  ),
);
log(`API answered ${response.status}:`);
console.log(await response.text());

// 5. Show what the payment did to the token.
// Public networks spread requests over many nodes, and some can be a block behind.
// Reading every number at the payment's own block keeps them consistent.
async function atPaymentBlock(job) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await job(receipt.blockNumber);
    } catch (error) {
      if (attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }
}
const readAt = (functionName, args = []) =>
  atPaymentBlock((blockNumber) =>
    publicClient.readContract({ address: KRYON_ADDRESS, abi: kryonAbi, functionName, args, blockNumber }),
  );
const [supply, burned, count, left, ethLeft] = await Promise.all([
  readAt('totalSupply'),
  readAt('totalFeesBurned'),
  readAt('totalMachinePayments'),
  readAt('balanceOf', [account.address]),
  atPaymentBlock((blockNumber) => publicClient.getBalance({ address: account.address, blockNumber })),
]);
log(`Machine payments so far: ${count}. Fees burned: ${kryn(burned)}. Supply left: ${kryn(supply)}.`);
log(`Agent wallet: ${kryn(left)} and ${formatEther(ethLeft)} ETH.`);
