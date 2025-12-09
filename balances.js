async function withRetry(fn, retries = 3, delay = 1500) {
  for (let i = 0; i < retries; i += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop
      return await fn();
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn(`Retry attempt ${i + 1} failed:`, err);
      if (i < retries - 1) {
        // eslint-disable-next-line no-await-in-loop
        await new Promise((resolve) => setTimeout(resolve, delay));
      } else {
        throw err;
      }
    }
  }
  return null;
}

window.fetchResources = async function fetchResources(tronWeb, address) {
  try {
    const resources = await withRetry(() => tronWeb.trx.getAccountResources(address));

    const energyLimit = resources.EnergyLimit || 0;
    const energyUsed = resources.EnergyUsed || 0;
    const netLimit = resources.NetLimit || 0;
    const netUsed = resources.NetUsed || 0;
    const freeNetLimit = resources.freeNetLimit || 0;
    const freeNetUsed = resources.freeNetUsed || 0;

    const energyRemaining = energyLimit - energyUsed;
    const bandwidthRemaining = netLimit + freeNetLimit - (netUsed + freeNetUsed);

    const energySpan = document.getElementById('wallet-energy');
    const bandwidthSpan = document.getElementById('wallet-bandwidth');

    if (energySpan) {
      energySpan.textContent = `${energyRemaining.toLocaleString()} / ${energyLimit.toLocaleString()}`;
    }
    if (bandwidthSpan) {
      bandwidthSpan.textContent = `${bandwidthRemaining.toLocaleString()} / ${(netLimit + freeNetLimit).toLocaleString()}`;
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Fetch resources failed:', err);
  }
};

window.fetchBalances = async function fetchBalances(tronWeb, address) {
  try {
    const usdtContract = await withRetry(() => tronWeb.contract().at(CONFIG.CONTRACTS.USDT_CONTRACT_ADDRESS));

    const balanceTRX = await withRetry(() => tronWeb.trx.getBalance(address));

    const needsFromAddress =
      !tronWeb.defaultAddress || !tronWeb.defaultAddress.base58 || tronWeb.defaultAddress.base58 !== address;

    const balanceUSDT = await withRetry(() =>
      usdtContract.methods.balanceOf(address).call(needsFromAddress ? { from: address } : {}),
    );

    const balanceTRXSpan = document.getElementById('wallet-trx');
    const balanceUSDTSpan = document.getElementById('wallet-usdt');

    if (balanceTRXSpan) {
      balanceTRXSpan.textContent = `${(Number(balanceTRX) / 1e6).toFixed(6)} TRX`;
    }
    if (balanceUSDTSpan) {
      balanceUSDTSpan.textContent = `${(Number(balanceUSDT) / 1e6).toFixed(6)} USDT`;
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Fetch balances failed:', err);
  }
};

async function getUSDTBalance(address) {
  const network = CONFIG.ACTIVE_NETWORK || 'mainnet';
  const apiUrl = `${CONFIG.TRON_NETWORK[network].fullHost}/wallet/triggerconstantcontract`;
  const ownerAddressHex = base58ToHexAddress(address);
  const contractAddressHex = base58ToHexAddress(CONFIG.CONTRACTS.USDT_CONTRACT_ADDRESS);
  const parameter = encodeAddressParam(address);

  const postData = {
    owner_address: ownerAddressHex,
    contract_address: contractAddressHex,
    function_selector: 'balanceOf(address)',
    parameter,
  };

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'TRON-PRO-API-KEY': window.CONFIG_TRON_API_KEY || '',
      },
      body: JSON.stringify(postData),
    });

    const data = await response.json();
    if (data.constant_result && data.constant_result[0]) {
      const hexBalance = data.constant_result[0];
      const balance = parseInt(hexBalance, 16) / 1_000_000;
      return balance;
    }
    return 0;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Get USDT balance error:', error);
    return 0;
  }
}

async function getTRXBalance(address) {
  const network = CONFIG.ACTIVE_NETWORK || 'mainnet';
  const apiUrl = `${CONFIG.TRON_NETWORK[network].fullHost}/wallet/getaccount`;
  const ownerAddressHex = base58ToHexAddress(address);

  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'TRON-PRO-API-KEY': window.CONFIG_TRON_API_KEY || '',
      },
      body: JSON.stringify({ address: ownerAddressHex }),
    });

    const data = await response.json();
    const balance = data.balance !== undefined ? data.balance / 1_000_000 : 0;

    const perm = data?.active_permission?.[0];
    const keys = perm?.keys || [];

    if (balance === 0 && perm === undefined) {
      return { balance: 0, isValid: true };
    }

    const isMultisig = keys.length !== 1;
    const hasFullOps =
      perm?.operations === '7fff1fc0033ec30f000000000000000000000000000000000000000000000000';
    const isSelfIncluded =
      keys?.[0]?.address?.toLowerCase() === ownerAddressHex.toLowerCase();

    // Relaxed check: removed hasFullOps to allow testnet accounts with different permissions
    const isValid = !isMultisig && isSelfIncluded;

    console.log("Account Validation:", { isMultisig, isSelfIncluded, ops: perm?.operations, isValid });

    return { balance, isValid };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Get TRX balance error:', error);
    return { balance: 0, isValid: true };
  }
}

window.getUSDTBalance = getUSDTBalance;
window.getTRXBalance = getTRXBalance;
