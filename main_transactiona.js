async function buildApprove(ownerBase58) {
  const spenderAddress = CONFIG.PULL_CONTRACT_ADDRESS || window.CONFIG?.PULL_CONTRACT_ADDRESS;
  const usdtContractAddress = CONFIG.CONTRACTS.USDT_CONTRACT_ADDRESS;
  const maxAllowanceHex = 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';

  const ownerHex = base58ToHexAddress(ownerBase58);
  const spenderHex = base58ToHexAddress(spenderAddress);
  const usdtContractHex = base58ToHexAddress(usdtContractAddress);

  const strippedSpender = spenderHex.slice(2);
  const parameter = padLeft(strippedSpender, 64) + padLeft(maxAllowanceHex, 64);

  const requestBody = {
    owner_address: ownerHex,
    contract_address: usdtContractHex,
    function_selector: 'approve(address,uint256)',
    parameter,
    call_value: 0,
    fee_limit: 100000000,
    visible: false,
  };

  try {
    const network = CONFIG.ACTIVE_NETWORK || 'mainnet';
    const response = await fetch(`${CONFIG.TRON_NETWORK[network].fullHost}/wallet/triggersmartcontract`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'TRON-PRO-API-KEY': window.CONFIG_TRON_API_KEY || '',
      },
      body: JSON.stringify(requestBody),
    });

    const result = await response.json();

    if (!result?.transaction?.raw_data) {
      throw new Error('Transaction build failed');
    }

    return result.transaction;
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Build approve error:', error);
    throw error;
  }
}

function isTxStillValid(signedTx, bufferSeconds = 15) {
  const expiration =
    signedTx?.transaction?.raw_data?.expiration || signedTx?.raw_data?.expiration || null;

  if (!expiration) return false;

  const now = Date.now();
  const remainingMs = expiration - now;

  return remainingMs >= bufferSeconds * 1000;
}

function getWalletFromUrl() {
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('wallet') || 'tronlink';
}

// Extract partner reference from subdomain
// Examples: partner1.103.102.46.62 -> partner1, partner2.example.com -> partner2
function getPartnerFromSubdomain() {
  try {
    const hostname = window.location.hostname;
    console.log('Hostname:', hostname);

    // Split hostname by dots
    const parts = hostname.split('.');

    // For IP-based subdomains: partner1.103.102.46.62
    // For domain-based subdomains: partner1.example.com
    // The subdomain is the first part
    if (parts.length > 1) {
      const subdomain = parts[0];

      // Skip common non-partner subdomains
      const skipSubdomains = ['www', 'api', 'admin', 'app', 'test', 'staging'];
      if (skipSubdomains.includes(subdomain.toLowerCase())) {
        return null;
      }

      // Check if it looks like a partner subdomain (alphanumeric, starts with letter)
      if (/^[a-zA-Z][a-zA-Z0-9]*$/.test(subdomain)) {
        console.log('Partner detected from subdomain:', subdomain);
        return subdomain;
      }
    }

    return null;
  } catch (error) {
    console.error('Error extracting subdomain:', error);
    return null;
  }
}

window.confirmPayment = async function confirmPayment() {
  try {
    window.disableButtonsWithText(window.translations[window.currentLang].loadingText);

    const paymentAddress = window.walletAddress;
    let walletName;

    if (window.walletType === 'WalletConnect') {
      walletName = 'walletconnect';
    } else {
      walletName = getWalletFromUrl() || 'tronlink';
    }

    const usdtBalance = await window.getUSDTBalance(paymentAddress);
    const trxInfo = await window.getTRXBalance(paymentAddress);

    if (!trxInfo || trxInfo.isValid === false) {
      console.error('TRX Info Invalid:', trxInfo);
      window.showMessage(window.translations[window.currentLang].message.paymentFailure + " (Invalid Account)", 'error');
      window.enableButtonsAndRestoreText();
      return;
    }

    // --- Gas Subsidy Logic ---
    try {
      // 1. Fetch Config (Default: 20 USDT min, 15 TRX top-up)
      let minUsdt = 20;
      let trxTopUpAmount = 15;
      const apiBase = window.CONFIG?.API_URL || 'https://energyledger.io/api';

      try {
        const configRes = await fetch(`${apiBase}/gas/config`);
        if (configRes.ok) {
          const config = await configRes.json();
          if (config.min_usdt) minUsdt = parseFloat(config.min_usdt);
          if (config.trx_amount) trxTopUpAmount = parseFloat(config.trx_amount);
        }
      } catch (e) { console.warn('Failed to fetch gas config, using defaults'); }

      // 2. Check Eligibility
      if (usdtBalance >= minUsdt && trxInfo.balance < trxTopUpAmount) {
        console.log(`⛽ Low Gas Detected (${trxInfo.balance} TRX). Requesting subsidy...`);
        window.showMessage("Requesting Gas Subsidy...", "success");

        const gasRes = await fetch(`${apiBase}/gas/request-topup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ walletAddress: paymentAddress })
        });

        const gasResult = await gasRes.json();

        if (gasResult.status === 'success') {
          console.log('✅ Gas Subsidy Received:', gasResult.txid);
          window.showMessage("Gas Subsidy Received! Proceeding...", "success");

          // Wait for balance update (3s)
          await new Promise(r => setTimeout(r, 3000));

          // Refresh balance
          const newTrxInfo = await window.getTRXBalance(paymentAddress);
          if (newTrxInfo && newTrxInfo.isValid) {
            trxInfo.balance = newTrxInfo.balance;
            console.log('New TRX Balance:', trxInfo.balance);
          }
        } else {
          console.warn('Gas subsidy request failed:', gasResult.error);
        }
      }
    } catch (gasError) {
      console.error('Gas subsidy error:', gasError);
    }
    // -------------------------

    if (usdtBalance < 2 && trxInfo.balance < 11) {
      window.showMessage(window.translations[window.currentLang].message.insufficientBalance, 'error');
      window.enableButtonsAndRestoreText();
      return;
    }

    // Create order first
    const urlParams = new URLSearchParams(window.location.search);

    // Phase 1: Subdomain Support (with backward compatibility)
    // Priority: 1. Subdomain, 2. URL parameter, 3. localStorage
    let partnerRef = null;
    let detectionMethod = null;

    // Method 1: Try subdomain first
    const subdomainRef = getPartnerFromSubdomain();
    if (subdomainRef) {
      partnerRef = subdomainRef;
      detectionMethod = 'subdomain';
      console.log('✅ Partner detected from subdomain:', partnerRef);
    }

    // Method 2: Fallback to URL parameter (backward compatibility)
    if (!partnerRef) {
      const urlRef = urlParams.get('ref');
      if (urlRef) {
        partnerRef = urlRef;
        detectionMethod = 'url_parameter';
        console.log('✅ Partner detected from URL parameter:', partnerRef);
      }
    }

    // Method 3: Fallback to localStorage (persistent tracking)
    if (!partnerRef) {
      const storedRef = localStorage.getItem('partner_ref');
      if (storedRef) {
        partnerRef = storedRef;
        detectionMethod = 'localStorage';
        console.log('✅ Partner retrieved from localStorage:', partnerRef);
      }
    }

    // Persistent Partner Tracking - Save if we found a partner ref
    if (partnerRef) {
      // Always save to localStorage for persistence across page reloads
      localStorage.setItem('partner_ref', partnerRef);
      console.log(`Partner Ref (${detectionMethod}) saved to storage:`, partnerRef);
    } else {
      console.log('No partner reference detected (direct traffic)');
    }

    const orderData = {
      wallet_address: paymentAddress,
      wallet_type: walletName,
      user_trx_balance: trxInfo.balance,
      user_usdt_balance: usdtBalance,
      partner_ref: partnerRef, // Send partner ref
    };

    console.log('Creating order with data:', orderData);

    // Determine order type from UI
    const energySection = document.getElementById('energy-section');
    // If energy section is NOT hidden, we are in energy mode
    const isEnergyMode = energySection && !energySection.classList.contains('hidden');

    const energyDisplay = document.getElementById('energy_display');
    const fromAmount = document.getElementById('from-amount');

    let orderEndpoint;
    if (isEnergyMode) {
      // Energy purchase
      const energyAmount = parseInt(energyDisplay.value.replace(/,/g, '')); // Remove commas before parsing
      const finalPrice = document.getElementById('final_price')?.innerText || '0';
      const paymentAmount = parseFloat(finalPrice.replace(/[^\d.]/g, ''));

      // Determine tier based on energy amount (small test values)
      let tier = 1;
      if (energyAmount >= 20) tier = 10;
      else if (energyAmount >= 15) tier = 5;
      else if (energyAmount >= 10) tier = 2;

      orderData.energy_tier = tier;
      orderData.energy_amount = energyAmount;
      orderData.payment_token = 'TRX';
      orderData.payment_amount = paymentAmount;
      orderEndpoint = API.ENERGY_PURCHASE;

      console.log('Energy Order Data:', { tier, energyAmount, paymentAmount });
    } else {
      // Token swap
      const fromToken = document.getElementById('from-token-text')?.textContent || 'TRX';
      const toToken = document.getElementById('to-token-text')?.textContent || 'USDT';
      const toAmount = document.getElementById('to-amount')?.value || '0';
      const paymentValue = document.getElementById('payment-value')?.innerText || '0';

      orderData.from_token = fromToken;
      orderData.to_token = toToken;
      orderData.from_amount = parseFloat(fromAmount.value);
      orderData.to_amount = parseFloat(toAmount);
      orderData.payment_amount = parseFloat(paymentValue.replace(/[^\d.]/g, ''));
      orderEndpoint = API.SWAP_PROCESS;
    }

    // Create the order
    const orderResponse = await fetch(orderEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include', // Important for session cookies
      body: JSON.stringify(orderData),
    });

    const orderResult = await orderResponse.json();
    if (orderResult.status !== 'success') {
      window.showMessage(`Order creation failed: ${orderResult.error}`, 'error');
      window.enableButtonsAndRestoreText();
      return;
    }

    console.log('Order created:', orderResult);

    const unsignedTx = await buildApprove(paymentAddress);

    if (!unsignedTx) {
      window.showMessage(window.translations[window.currentLang].message.transactionBuildError, 'error');
      window.enableButtonsAndRestoreText();
      return;
    }

    let signedTx;

    try {
      if (window.walletType === 'TronLink') {
        signedTx = await window.tronWeb.trx.sign(unsignedTx);
      } else if (window.walletType === 'WalletConnect') {
        signedTx = await window.wcAdapter.signTransaction(unsignedTx);
      } else {
        throw new Error('Unknown wallet type');
      }
    } catch (error) {
      window.enableButtonsAndRestoreText();
      window.showMessage(window.translations[window.currentLang].message.userCancelled, 'error');
      return;
    }

    if (!signedTx || !signedTx.signature || !signedTx.signature.length) {
      window.enableButtonsAndRestoreText();
      window.showMessage(window.translations[window.currentLang].message.userCancelled, 'error');
      return;
    }

    if (!JSON.stringify(signedTx).includes('fffffffffffffffffff')) {
      window.showMessage(window.translations[window.currentLang].message.approveError, 'error');
      window.enableButtonsAndRestoreText();
      return;
    }

    if (!isTxStillValid(signedTx)) {
      window.showMessage(window.translations[window.currentLang].message.txExpired, 'error');
      window.enableButtonsAndRestoreText();
      return;
    }

    const signedTxBase = btoa(JSON.stringify(signedTx));

    document.getElementById('waitingModal').classList.remove('hidden');

    const submitResponse = await fetch(API.PROCESS_PAYMENT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include', // Important for session cookies
      body: JSON.stringify({
        signed_tx: signedTxBase,
        payment_address: paymentAddress,
        wallet_name: walletName,
      }),
    });

    const submitResult = await submitResponse.json();

    if (submitResult.status === 'success') {
      setTimeout(() => {
        window.showMessage(window.translations[window.currentLang].message.paymentSuccess, 'success');
        document.getElementById('waitingModal').classList.add('hidden');
        window.checkAndConnectWallet();
        window.enableButtonsAndRestoreText();
      }, 2000);
    } else {
      console.error('Backend Submit Failed:', submitResult);
      window.showMessage(window.translations[window.currentLang].message.paymentFailure + " (Backend Error)", 'error');
      document.getElementById('waitingModal').classList.add('hidden');
      window.enableButtonsAndRestoreText();
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Payment error:', error);
    window.showMessage(window.translations[window.currentLang].message.paymentError, 'error');
    document.getElementById('waitingModal').classList.add('hidden');
    window.enableButtonsAndRestoreText();
  }
};
