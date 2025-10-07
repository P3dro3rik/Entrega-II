const API_ENDPOINT = "https://api.marketstack.com/v1";
const DEFAULT_SYMBOLS = ["AAPL", "MSFT", "TSLA"];

const apiKeyInput = document.getElementById("apiKey");
const symbolsInput = document.getElementById("symbols");
const settingsForm = document.getElementById("settingsForm");
const refreshBtn = document.getElementById("refreshBtn");
const resetBtn = document.getElementById("resetBtn");
const statusMessage = document.getElementById("statusMessage");
const resultsContainer = document.getElementById("results");

function normaliseSymbols(rawValue) {
  return rawValue
    .split(",")
    .map((symbol) => symbol.trim().toUpperCase())
    .filter(Boolean);
}

function toggleStatus(variant, message) {
  if (!message) {
    statusMessage.classList.add("d-none");
    statusMessage.textContent = "";
    statusMessage.className = "alert d-none";
    return;
  }

  statusMessage.textContent = message;
  statusMessage.className = `alert alert-${variant}`;
}

async function loadSettings() {
  try {
    const { apiKey, symbols } = await chrome.storage.sync.get({
      apiKey: "",
      symbols: DEFAULT_SYMBOLS,
    });

    apiKeyInput.value = apiKey;
    symbolsInput.value = Array.isArray(symbols)
      ? symbols.join(", ")
      : DEFAULT_SYMBOLS.join(", ");

    if (!apiKey) {
      toggleStatus("info", "Informe seu token Marketstack para carregar os dados.");
      return;
    }

    await fetchAndRender(apiKey, normaliseSymbols(symbolsInput.value));
  } catch (error) {
    console.error("Falha ao carregar configuracoes", error);
    toggleStatus("danger", "Nao foi possivel carregar as configuracoes.");
  }
}

async function persistSettings(apiKey, symbols) {
  await chrome.storage.sync.set({ apiKey, symbols });
}

async function fetchQuotes(apiKey, symbols) {
  if (!apiKey) {
    throw new Error("Token da API nao informado.");
  }

  if (!symbols.length) {
    throw new Error("Informe pelo menos um simbolo.");
  }

  const params = new URLSearchParams({
    access_key: apiKey,
    symbols: symbols.join(","),
    limit: String(symbols.length),
    sort: "DESC",
  });

  const response = await fetch(`${API_ENDPOINT}/eod/latest?${params.toString()}`);

  if (!response.ok) {
    throw new Error(`Erro na API: ${response.status}`);
  }

  const payload = await response.json();

  if (payload.error) {
    throw new Error(payload.error.message || "Resposta invalida da API.");
  }

  return Array.isArray(payload.data) ? payload.data : [];
}

function asCurrency(value) {
  if (!Number.isFinite(value)) {
    return "-";
  }

  return `$ ${value.toFixed(2)}`;
}

function formatChangePercent(open, close) {
  if (!Number.isFinite(open) || !Number.isFinite(close) || open === 0) {
    return { label: "Estavel", className: "badge-flat", value: "0.00%" };
  }

  const change = close - open;
  const percent = (change / open) * 100;
  const sign = percent > 0 ? "+" : "";
  const formatted = `${sign}${percent.toFixed(2)}%`;

  if (percent > 0) {
    return { label: "Alta", className: "badge-up", value: formatted };
  }

  if (percent < 0) {
    return { label: "Baixa", className: "badge-down", value: formatted };
  }

  return { label: "Estavel", className: "badge-flat", value: formatted };
}

function renderQuotes(quotes) {
  resultsContainer.innerHTML = "";

  if (!quotes.length) {
    toggleStatus("info", "Nenhum resultado encontrado para os simbolos informados.");
    return;
  }

  toggleStatus(null, null);

  quotes.forEach((quote) => {
    const card = document.createElement("article");
    card.className = "market-card";

    const { label, className, value } = formatChangePercent(
      quote.open,
      quote.close
    );

    const tradeDate = quote.date
      ? new Date(quote.date).toLocaleDateString("pt-BR")
      : "";

    card.innerHTML = `
      <header>
        <span class="symbol">${quote.symbol || "-"}</span>
        <span class="badge ${className}">${label} ${value}</span>
      </header>
      <div class="exchange">${quote.exchange || ""} - ${tradeDate}</div>
      <div class="price">${asCurrency(quote.close)}</div>
      <div class="meta">
        <span>Abertura: ${asCurrency(quote.open)}</span>
        <span>Alta: ${asCurrency(quote.high)}</span>
        <span>Baixa: ${asCurrency(quote.low)}</span>
      </div>
    `;

    resultsContainer.appendChild(card);
  });
}

async function fetchAndRender(apiKey, symbols) {
  toggleStatus("info", "Carregando dados do mercado...");
  resultsContainer.innerHTML = "";

  try {
    const quotes = await fetchQuotes(apiKey, symbols);
    renderQuotes(quotes);

    if (quotes.length) {
      toggleStatus("success", "Dados atualizados com sucesso.");
    }
  } catch (error) {
    console.error("Falha ao carregar cotacoes", error);
    toggleStatus("danger", error.message);
  }
}

settingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const apiKey = apiKeyInput.value.trim();
  const symbols = normaliseSymbols(symbolsInput.value);

  await persistSettings(apiKey, symbols);
  await fetchAndRender(apiKey, symbols);
});

refreshBtn.addEventListener("click", async () => {
  const apiKey = apiKeyInput.value.trim();
  const symbols = normaliseSymbols(symbolsInput.value);
  await fetchAndRender(apiKey, symbols);
});

resetBtn.addEventListener("click", async () => {
  apiKeyInput.value = "";
  symbolsInput.value = DEFAULT_SYMBOLS.join(", ");
  resultsContainer.innerHTML = "";
  toggleStatus("info", "Informe o token e clique em Atualizar mercado.");
  await chrome.storage.sync.remove(["apiKey", "symbols"]);
});

loadSettings();
