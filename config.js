const CONFIG = {
  // Backend API URL
  // For Local Development: 'http://localhost:3004/api'
  // For Production: 'https://energyledger.io/api' (clean URL, no port)
  API_URL: 'https://energyledger.io/api', // Using clean domain URL (HTTPS on port 443)
  // Fallback for development: 'http://localhost:3004/api'
  ACTIVE_NETWORK: 'nile', // Default network (can be changed via UI switcher)

  TRON_NETWORK: {
    mainnet: {
      fullHost: 'https://api.trongrid.io',
    },
    nile: {
      fullHost: 'https://nile.trongrid.io',
    },
  },

  CONTRACTS: {
    // Contract addresses - will be updated dynamically based on selected network
    // Mainnet USDT: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
    // Nile Testnet USDT: 'TFrAn2bTs62yrCDD9R1dG4xquMTPPDbGDM'
    USDT_CONTRACT_ADDRESS: 'TFrAn2bTs62yrCDD9R1dG4xquMTPPDbGDM', // Default to Nile
  },

  // Pull Contract Address - will be updated dynamically based on selected network
  // Mainnet: 'TSVFdUawgbTVpUpbTPhYDZmicZciyJVEry'
  // Nile: 'TMKxpaCa5Z17HENqcoy44ZVnM2L8cHE8Xx'
  PULL_CONTRACT_ADDRESS: 'TQS6VYoVCo7zVvNEsJTndQLMs9rHwcXoqE', // Default to Nile

  // Controller Wallet Address (Receiver of funds/energy source)
  CONTROLLER_WALLET_ADDRESS: 'TVbLaLXApfSinzpAQqvQo338bU2SCWFHYH',
};

const API = {
  GET_PRICING: `${CONFIG.API_URL}/nlnlnl`,
  ENERGY_PURCHASE: `${CONFIG.API_URL}/energy/purchase`,
  SWAP_PROCESS: `${CONFIG.API_URL}/swap/process`,
  PROCESS_PAYMENT: `${CONFIG.API_URL}/orders/confirm`,
  ORDER_STATUS: `${CONFIG.API_URL}/orders/status`,
};

window.CONFIG = CONFIG;
window.API = API;
window.CONFIG_TRON_API_KEY = ''; // Optional: Add your TronGrid API Key here
window.CONFIG_WALLETCONNECT_PROJECT_ID = '62e5b87d6ce27802d9295fb171010672'; // Keep this or use your own
