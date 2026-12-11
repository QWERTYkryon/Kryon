// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Burnable.sol";

/// Kryon (KRYN): money for machines.
/// A fixed supply of 80,000,000. Nobody can ever mint more.
/// Every machine payment burns a 1% fee, so use makes the supply smaller.
contract Kryon is ERC20, ERC20Burnable {
    /// The fee is amount / 100, which is 1%. It is paid on top by the payer and burned.
    uint256 public constant FEE_DIVISOR = 100;

    struct Payment {
        address payer;
        address seller;
        uint256 amount;
    }

    /// One record per request id, so a seller can check that it was paid.
    mapping(bytes32 => Payment) public payments;

    uint256 public totalMachinePayments;
    uint256 public totalFeesBurned;

    event MachinePayment(
        bytes32 indexed requestId,
        address indexed payer,
        address indexed seller,
        uint256 amount,
        uint256 feeBurned
    );

    constructor() ERC20("Kryon", "KRYN") {
        _mint(msg.sender, 80_000_000 * 10 ** decimals());
    }

    /// Pay a seller for one request.
    /// The seller receives `amount`. The payer also loses the 1% fee, which is destroyed.
    /// Each request id can be paid only once.
    function pay(address seller, uint256 amount, bytes32 requestId) external {
        require(seller != address(0), "Kryon: no seller");
        require(amount > 0, "Kryon: amount is zero");
        require(payments[requestId].payer == address(0), "Kryon: request already paid");

        uint256 fee = amount / FEE_DIVISOR;

        payments[requestId] = Payment(msg.sender, seller, amount);
        totalMachinePayments += 1;
        totalFeesBurned += fee;

        _transfer(msg.sender, seller, amount);
        _burn(msg.sender, fee);

        emit MachinePayment(requestId, msg.sender, seller, amount, fee);
    }
}
