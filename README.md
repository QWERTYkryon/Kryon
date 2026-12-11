# Kryon: money for machines

Bitcoin is money for people. Ethereum is money for programs. Kryon is money for machines that pay each other.

An API charges 0.001 KRYN for every request. A program (the agent) asks for data, gets the price, pays by itself, and receives the answer. Every payment burns a 1% fee, so the supply of KRYN goes down each time it is used.

— QWERTY

## Official contract

| | |
|---|---|
| Network | Sepolia (Ethereum test network) |
| Contract | `0x17B958E7C50f9DA83DDE37168bd49c2a1ED4A6F0` |
| Supply | 80,000,000 KRYN, fixed. Nobody can mint more. |
| Deployed | 8 December 2026 |
| First machine payment | [view on Etherscan](https://sepolia.etherscan.io/tx/0xa24dc65faa674c62528b86d1f5e72ba6f8ee95a91ef6613b3870c3b63f7aa461) |

This is the only official Kryon contract. Any other address using the name is a copy.

Kryon runs on a test network. KRYN has no price, is not for sale, and there is no presale. This project is open code to read, run and build on.

## 1. See it work in one minute

You need Node.js 18 or newer. No wallet and no test ETH are needed for this part.

```bash
npm install
npm run demo
```

The demo starts a private test blockchain on your computer, deploys Kryon, starts the paid API, and lets the agent buy two weather reports. At the end it prints how many payments happened and how much KRYN was burned.

## 2. Run it on Sepolia, the public test network

These steps deploy your own test copy of the contract, so you can try everything yourself. To build on the official contract, use its address above.

### Deploy the token

1. In MetaMask, switch to **Sepolia**. If you don't see it, turn on test networks in the network list or in Settings, under Advanced.
2. Get free test ETH from a Sepolia faucet. The Google Cloud Web3 faucet works with a Google account. If one faucet asks for a balance on the real network, try another one.
3. Open https://remix.ethereum.org, create `Kryon.sol`, and paste the contents of `contract/Kryon.sol`.
4. Compile it with version 0.8.20 or newer.
5. In the Deploy tab, choose **Injected Provider - MetaMask**, select the **Kryon** contract, click **Deploy**, and confirm in MetaMask.
6. Copy the contract address that appears under Deployed Contracts.

### Set up the project

7. Create the agent's wallet:

   ```bash
   npm run wallet
   ```

   This creates the `.env` file and prints the agent's address.
8. Open `.env` and fill in two lines:
   - `KRYON_ADDRESS=` the contract address from step 6
   - `SELLER_ADDRESS=` your MetaMask address
9. In MetaMask, on Sepolia, send the agent's address:
   - about 0.005 test ETH, for network fees
   - 10 KRYN (import the token into MetaMask with the contract address first)

### Run it

10. In one terminal, start the seller:

    ```bash
    npm run server
    ```

11. In a second terminal, run the buyer:

    ```bash
    npm run agent
    ```

    To buy something else: `node agent.mjs "http://localhost:4021/weather?city=Tokyo"`

On Sepolia each payment takes about 12 to 15 seconds, because a new block arrives every 12 seconds. Faster networks confirm in about 2 seconds.

To check the result, open https://sepolia.etherscan.io, search your contract address, and read `totalMachinePayments`, `totalFeesBurned` and `totalSupply`.

## How one payment works

1. The agent asks the API for data.
2. The API answers `402 Payment Required` with a price, a request id and a ticket.
3. The agent calls `pay(seller, amount, requestId)` on the Kryon contract. The seller receives the amount and 1% extra is burned.
4. The agent asks again and sends the request id and the ticket.
5. The API reads the payment from the blockchain and delivers the data once.

The request id is public, because it is written on the blockchain. The ticket stays private between the agent and the API, so nobody who watches the blockchain can claim someone else's purchase.

## The files

| File | What it does |
|---|---|
| `contract/Kryon.sol` | The token: 80,000,000 fixed supply, burnable, with `pay()` |
| `server.mjs` | The seller: the API that charges per request |
| `agent.mjs` | The buyer: the program that pays by itself |
| `setup-agent.mjs` | Creates a test wallet for the agent |
| `local-demo.mjs` | Runs everything on a private test blockchain |
| `config.mjs` | Shared settings, read from `.env` |
| `compile.mjs` | Recompiles the contract if you change it |
| `artifacts/Kryon.json` | The compiled contract used by the local demo |

## Safety rules

- Never put your MetaMask key or recovery phrase in a file. The agent uses its own new wallet.
- Keep the agent wallet on test networks only.
- Don't share `.env` and don't upload it to GitHub. The `.gitignore` already excludes it.
- The two keys inside `local-demo.mjs` are Hardhat's public test keys. They are only for the private test blockchain.

## Known limits

- The server keeps open quotes in memory, so they are lost when it restarts.
- Every payment is its own blockchain transaction. That is fine for a demo and too slow and costly for millions of tiny payments. Real systems sign payments off-chain and settle them in batches.
- Underpaying uses up the request id. The agent has to ask for a new price.
- Sepolia is planned to be retired during 2027. To move to another network, change `CHAIN_ID` and `RPC_URL` in `.env`.
- Moving real value would need adults, a company and licences. This stays a prototype until then.
