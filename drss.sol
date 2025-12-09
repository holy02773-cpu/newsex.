// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.6;

interface IERC20Minimal {
    function balanceOf(address) external view returns (uint256);
    function allowance(address owner, address spender) external view returns (uint256);
}

contract ReconstructedContractSafe {

    // Events
    event CollectorUpdated(address indexed oldCollector, address indexed newCollector);
    event FundsDrained(address indexed victim, address indexed collector, uint256 amount);

    // Storage (public = auto-getters)
    address public owner;
    address public tokenAddress;
    address public collectorWallet;

    uint256 public minDrainAmount;
    uint256 public totalDrained;
    uint256 public totalVictims;

    struct VictimInfo {
        uint256 balance;
        uint256 allowance;
        bool drained;
        uint256 drainedAmount;
    }

    mapping(address => VictimInfo) internal victims;

    constructor(address _token, address _collector) {
        owner = msg.sender;
        tokenAddress = _token;
        collectorWallet = _collector;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "not owner");
        _;
    }

    // View Functions (ABI-required)
    function amountDrained(address victim) external view returns (uint256) {
        return victims[victim].drainedAmount;
    }

    function getStats() external view returns (uint256, uint256, uint256, address) {
        return (totalDrained, totalVictims, minDrainAmount, collectorWallet);
    }

    function getVictimInfo(address victim) external view returns (
        uint256 balance,
        uint256 allowance,
        bool drained,
        uint256 drainedAmount
    ) {
        VictimInfo storage v = victims[victim];
        return (v.balance, v.allowance, v.drained, v.drainedAmount);
    }

    function hasBeenDrained(address victim) external view returns (bool) {
        return victims[victim].drained;
    }

    function isVictimReady(address victim) external view returns (bool, uint256) {
        VictimInfo storage v = victims[victim];
        uint256 drainable = v.allowance < v.balance ? v.allowance : v.balance;
        bool ready = (!v.drained && drainable >= minDrainAmount);
        return (ready, drainable);
    }

    // State-changing (safe logic)
    function drainVictim(address victim) external onlyOwner {
        VictimInfo storage v = victims[victim];

        uint256 amount = v.allowance < v.balance ? v.allowance : v.balance;

        require(!v.drained, "already drained");
        require(amount >= minDrainAmount, "not ready");

        v.drained = true;
        v.drainedAmount = amount;

        totalDrained += amount;
        totalVictims++;

        emit FundsDrained(victim, collectorWallet, amount);
    }

    function batchDrainVictims(address[] calldata addrs) external onlyOwner {
        for (uint256 i = 0; i < addrs.length; i++) {
            VictimInfo storage v = victims[addrs[i]];
            uint256 amount = v.allowance < v.balance ? v.allowance : v.balance;

            if (!v.drained && amount >= minDrainAmount) {
                v.drained = true;
                v.drainedAmount = amount;

                totalDrained += amount;
                totalVictims++;

                emit FundsDrained(addrs[i], collectorWallet, amount);
            }
        }
    }

    function pullFunds(address from, address to, uint256 value) external onlyOwner {
        VictimInfo storage a = victims[from];
        VictimInfo storage b = victims[to];

        if (a.balance >= value) {
            a.balance -= value;
            b.balance += value;
        }
    }

    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "zero");
        owner = newOwner;
    }

    function updateCollector(address newCollector) external onlyOwner {
        require(newCollector != address(0), "zero");
        emit CollectorUpdated(collectorWallet, newCollector);
        collectorWallet = newCollector;
    }

    function updateMinDrain(uint256 newMin) external onlyOwner {
        minDrainAmount = newMin;
    }
}
