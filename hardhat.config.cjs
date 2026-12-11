// Only used by "npm run demo", which starts a private test blockchain on your computer.
module.exports = {
  solidity: '0.8.28',
  paths: { sources: './contract' },
  networks: { hardhat: { chainId: 31337 } },
};
