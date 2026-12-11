// Runs the whole idea on a private test blockchain on your own computer.
// Nothing here touches a real network or real money.
//
//   npm run demo
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createPublicClient, createWalletClient, defineChain, formatUnits, http, parseUnits } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

const here = fileURLToPath(new URL('.', import.meta.url));
const RPC_URL = 'http://127.0.0.1:8545';
const PORT = '4021';

// Hardhat's built-in test keys. Everyone knows them, so never use them on a real network.
const seller = privateKeyToAccount('0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80');
const AGENT_KEY = '0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d';
const agent = privateKeyToAccount(AGENT_KEY);

const chain = defineChain({
  id: 31337,
  name: 'Local test chain',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
});
const publicClient = createPublicClient({ chain, transport: http(RPC_URL) });
const wallet = createWalletClient({ account: seller, chain, transport: http(RPC_URL) });
const { abi, bytecode } = JSON.parse(readFileSync(new URL('./artifacts/Kryon.json', import.meta.url), 'utf8'));

const children = [];
const cleanUp = () => children.forEach((child) => child.kill());
process.on('exit', cleanUp);
process.on('SIGINT', () => process.exit(130));

const step = (text) => console.log(`\n=== ${text} ===`);
const kryn = (units) => `${formatUnits(units, 18)} KRYN`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function fail(text) {
  console.error(`\nDemo stopped: ${text}`);
  process.exit(1);
}

// 1. Start a private blockchain.
step('1. Starting a private test blockchain');
const hardhatCli = createRequire(import.meta.url).resolve('hardhat/internal/cli/cli.js');
const node = spawn(process.execPath, [hardhatCli, 'node', '--port', '8545'], {
  cwd: here,
  env: { ...process.env, HARDHAT_DISABLE_TELEMETRY_PROMPT: 'true' },
  stdio: ['ignore', 'ignore', 'pipe'],
});
children.push(node);
let nodeError = '';
node.stderr.on('data', (chunk) => (nodeError += chunk));
node.on('exit', (code) => {
  if (code !== null && code !== 0) fail(`the test blockchain could not start. Is port 8545 already in use?\n${nodeError}`);
});

let ready = false;
for (let attempt = 0; attempt < 120 && !ready; attempt++) {
  ready = await publicClient.getChainId().then(() => true, () => false);
  if (!ready) await sleep(250);
}
if (!ready) fail('the test blockchain did not answer in time.');
console.log('Ready.');

// 2. Deploy Kryon. All 80,000,000 KRYN go to the seller, who deploys it.
step('2. Deploying the Kryon contract');
const deployHash = await wallet.deployContract({ abi, bytecode });
const { contractAddress } = await publicClient.waitForTransactionReceipt({ hash: deployHash });
const read = (functionName, args = []) => publicClient.readContract({ address: contractAddress, abi, functionName, args });
console.log(`Kryon lives at ${contractAddress}`);
console.log(`Supply: ${kryn(await read('totalSupply'))}`);

// 3. Give the agent some KRYN to spend.
step('3. Giving the agent 10 KRYN');
const fundHash = await wallet.writeContract({
  address: contractAddress,
  abi,
  functionName: 'transfer',
  args: [agent.address, parseUnits('10', 18)],
});
await publicClient.waitForTransactionReceipt({ hash: fundHash });
console.log(`Agent ${agent.address} now has ${kryn(await read('balanceOf', [agent.address]))}`);

// 4. Start the paid API.
step('4. Starting the paid API');
const shared = { ...process.env, CHAIN_ID: '31337', RPC_URL, KRYON_ADDRESS: contractAddress };
const server = spawn(process.execPath, ['server.mjs'], {
  cwd: here,
  env: { ...shared, SELLER_ADDRESS: seller.address, PORT, PRICE_KRYN: '0.001' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
children.push(server);
await new Promise((resolve) => {
  server.stdout.on('data', (chunk) => {
    for (const line of String(chunk).split('\n').filter(Boolean)) console.log(`  server: ${line}`);
    if (String(chunk).includes('listening')) resolve();
  });
  server.on('exit', () => fail('the API server stopped.'));
});

// 5. Let the agent buy two things by itself.
for (const city of ['Madrid', 'Tokyo']) {
  step(`5. The agent buys the weather in ${city}`);
  const run = spawn(process.execPath, ['agent.mjs', `http://localhost:${PORT}/weather?city=${city}`], {
    cwd: here,
    env: { ...shared, AGENT_PRIVATE_KEY: AGENT_KEY },
    stdio: 'inherit',
  });
  const code = await new Promise((resolve) => run.on('exit', resolve));
  if (code !== 0) fail('the agent could not finish its purchase.');
  await sleep(100);
}

// 6. The result.
step('6. What happened');
const [supply, burned, count, sellerBalance] = await Promise.all([
  read('totalSupply'),
  read('totalFeesBurned'),
  read('totalMachinePayments'),
  read('balanceOf', [seller.address]),
]);
console.log(`Machine payments: ${count}`);
console.log(`Fees burned:      ${kryn(burned)}`);
console.log(`Supply left:      ${kryn(supply)}  (it started at 80000000)`);
console.log(`Seller balance:   ${kryn(sellerBalance)}`);
console.log('\nNo human approved anything. A program asked, paid, and got its answer.');
process.exit(0);
