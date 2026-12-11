// Shared settings for the server and the agent.
import { existsSync, readFileSync } from 'node:fs';
import { createPublicClient, defineChain, getAddress, http, parseAbi } from 'viem';
import { sepolia } from 'viem/chains';

// Read KEY=value lines from .env. Values already set in the environment win.
const envFile = new URL('./.env', import.meta.url);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2];
  }
}

/** Returns a setting, or stops with a clear message if it is missing. */
export function need(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. Add it to the .env file (see .env.example).`);
    process.exit(1);
  }
  return value;
}

const CHAIN_ID = Number(process.env.CHAIN_ID || sepolia.id);
const LOCAL = CHAIN_ID === 31337;
const RPC_URL =
  process.env.RPC_URL || (LOCAL ? 'http://127.0.0.1:8545' : 'https://ethereum-sepolia-rpc.publicnode.com');

export const chain =
  CHAIN_ID === sepolia.id
    ? sepolia
    : defineChain({
        id: CHAIN_ID,
        name: LOCAL ? 'Local test chain' : `Chain ${CHAIN_ID}`,
        nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
        rpcUrls: { default: { http: [RPC_URL] } },
      });

export const transport = http(RPC_URL);
export const publicClient = createPublicClient({ chain, transport });

export const KRYON_ADDRESS = getAddress(need('KRYON_ADDRESS'));

// The only parts of the Kryon contract these scripts use.
export const kryonAbi = parseAbi([
  'function pay(address seller, uint256 amount, bytes32 requestId)',
  'function payments(bytes32 requestId) view returns (address payer, address seller, uint256 amount)',
  'function balanceOf(address account) view returns (uint256)',
  'function totalSupply() view returns (uint256)',
  'function totalMachinePayments() view returns (uint256)',
  'function totalFeesBurned() view returns (uint256)',
]);

export const DECIMALS = 18;
