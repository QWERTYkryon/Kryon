// Creates a brand-new wallet for the agent and saves its key in .env.
// Use this wallet only on test networks. Never put your MetaMask key or recovery phrase in a file.
import { appendFileSync, copyFileSync, existsSync, readFileSync } from 'node:fs';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const envFile = new URL('./.env', import.meta.url);
const exampleFile = new URL('./.env.example', import.meta.url);

if (!existsSync(envFile)) {
  copyFileSync(exampleFile, envFile);
  console.log('Created .env from .env.example.');
}

const current = readFileSync(envFile, 'utf8');
const saved = current.match(/^AGENT_PRIVATE_KEY=(0x[0-9a-fA-F]{64})\s*$/m);

let address;
if (saved) {
  address = privateKeyToAccount(saved[1]).address;
  console.log('The agent already has a wallet.');
} else {
  const key = generatePrivateKey();
  address = privateKeyToAccount(key).address;
  appendFileSync(envFile, `${current.endsWith('\n') || current === '' ? '' : '\n'}AGENT_PRIVATE_KEY=${key}\n`);
  console.log('Created a new agent wallet and saved its key in .env.');
}

console.log(`\nAgent address: ${address}\n`);
console.log('From MetaMask, on the test network, send this address:');
console.log('  1. about 0.005 test ETH, for network fees');
console.log('  2. some KRYN, for example 10');
