// Compiles contract/Kryon.sol and writes artifacts/Kryon.json (ABI + bytecode).
// You only need this if you change the contract. Remix compiles it for you when you deploy.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const solc = require('solc');

const source = readFileSync(new URL('./contract/Kryon.sol', import.meta.url), 'utf8');

const input = {
  language: 'Solidity',
  sources: { 'Kryon.sol': { content: source } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: 'cancun',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  },
};

// Lets the compiler find the OpenZeppelin files inside node_modules.
function findImports(path) {
  try {
    return { contents: readFileSync(require.resolve(path), 'utf8') };
  } catch {
    return { error: `File not found: ${path}` };
  }
}

const output = JSON.parse(solc.compile(JSON.stringify(input), { import: findImports }));

const errors = (output.errors ?? []).filter((e) => e.severity === 'error');
if (errors.length > 0) {
  for (const e of errors) console.error(e.formattedMessage);
  process.exit(1);
}

const contract = output.contracts['Kryon.sol'].Kryon;
mkdirSync(new URL('./artifacts/', import.meta.url), { recursive: true });
writeFileSync(
  new URL('./artifacts/Kryon.json', import.meta.url),
  JSON.stringify({ abi: contract.abi, bytecode: '0x' + contract.evm.bytecode.object }, null, 2) + '\n',
);

console.log(`Compiled Kryon. Bytecode: ${contract.evm.bytecode.object.length / 2} bytes.`);
