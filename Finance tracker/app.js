const STORAGE_KEY = "daily-finance-transactions-v1";
const expenseCategories = ["Food", "Transport", "Shopping", "Bills", "Health", "Entertainment", "Other"];
const incomeCategories = ["Salary", "Freelance", "Gift", "Other"];
const categoryColors = {
  Food: "#e5a56a",
  Transport: "#6d9fc0",
  Shopping: "#a28bc2",
  Bills: "#dc8274",
  Health: "#72a995",
  Entertainment: "#e3bf67",
  Salary: "#5c9b76",
  Freelance: "#6c9f9b",
  Gift: "#ce8eaa",
  Other: "#9aa398"
};
const expenseIcons = {
  Food: "◌",
  Transport: "↗",
  Shopping: "◇",
  Bills: "▤",
  Health: "+",
  Entertainment: "♪",
  Other: "·",
  Salary: "↗",
  Freelance: "✳",
  Gift: "♡"
};

const monthSelect = document.querySelector("#month-select");
const balanceAmount = document.querySelector("#balance-amount");
const balanceCaption = document.querySelector("#balance-caption");
const incomeTotal = document.querySelector("#income-total");
const expenseTotal = document.querySelector("#expense-total");
const categoryList = document.querySelector("#category-list");
const transactionList = document.querySelector("#transaction-list");
const transactionCount = document.querySelector("#transaction-count");
const dialog = document.querySelector("#transaction-dialog");
const form = document.querySelector("#transaction-form");
const descriptionInput = document.querySelector("#description");
const amountInput = document.querySelector("#amount");
const dateInput = document.querySelector("#date");
const categorySelect = document.querySelector("#category");
const formError = document.querySelector("#form-error");
const notice = document.querySelector("#notice");

let transactions = loadTransactions();
let activeFilter = "all";

function isTransaction(value) {
  return value !== null
    && typeof value === "object"
    && typeof value.id === "string"
    && typeof value.description === "string"
    && typeof value.amount === "number"
    && Number.isFinite(value.amount)
    && value.amount > 0
    && (value.type === "income" || value.type === "expense")
    && typeof value.category === "string"
    && typeof value.date === "string"
    && /^\d{4}-\d{2}-\d{2}$/.test(value.date);
}

function loadTransactions() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return [];
    const parsed = JSON.parse(saved);
    if (!Array.isArray(parsed) || !parsed.every(isTransaction)) {
      throw new Error("Saved transactions have an unexpected format.");
    }
    return parsed;
  } catch (error) {
    showNotice("We couldn’t read your saved transactions. Your existing data was left untouched.");
    return [];
  }
}

function saveTransactions(nextTransactions) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextTransactions));
    return true;
  } catch (error) {
    showNotice("This transaction couldn’t be saved. Check your browser’s storage settings and try again.");
    return false;
  }
}

function showNotice(message) {
  notice.textContent = message;
  notice.hidden = false;
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function monthKey(dateString) {
  return dateString.slice(0, 7);
}

function formatMoney(amount, { signed = false } = {}) {
  const formatted = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2
  }).format(Math.abs(amount));
  if (!signed || amount === 0) return formatted;
  return `${amount > 0 ? "+" : "−"}${formatted}`;
}

function populateMonths() {
  const now = new Date();
  const months = [];
  for (let offset = 0; offset < 12; offset += 1) {
    const month = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
    const label = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(month);
    months.push(`<option value="${key}">${label}</option>`);
  }
  monthSelect.innerHTML = months.join("");
  monthSelect.value = monthKey(localDateString());
}

function selectedMonthTransactions() {
  return transactions.filter((transaction) => monthKey(transaction.date) === monthSelect.value);
}

function renderSummary(monthTransactions) {
  const income = monthTransactions
    .filter((transaction) => transaction.type === "income")
    .reduce((total, transaction) => total + transaction.amount, 0);
  const expenses = monthTransactions
    .filter((transaction) => transaction.type === "expense")
    .reduce((total, transaction) => total + transaction.amount, 0);
  const balance = income - expenses;

  balanceAmount.textContent = formatMoney(balance);
  balanceCaption.textContent = balance < 0
    ? "Spending is higher than income this month"
    : "What’s left after this month’s spending";
  incomeTotal.textContent = formatMoney(income);
  expenseTotal.textContent = formatMoney(expenses);

  renderCategories(monthTransactions.filter((transaction) => transaction.type === "expense"));
}

function renderCategories(expenses) {
  const totals = new Map();
  for (const transaction of expenses) {
    totals.set(transaction.category, (totals.get(transaction.category) || 0) + transaction.amount);
  }
  const sortedCategories = [...totals.entries()].sort((first, second) => second[1] - first[1]);
  const largest = sortedCategories[0]?.[1] || 0;

  if (sortedCategories.length === 0) {
    categoryList.innerHTML = '<p class="empty-categories">Your category breakdown will show up here.</p>';
    return;
  }

  categoryList.innerHTML = sortedCategories.map(([category, total]) => {
    const color = categoryColors[category] || categoryColors.Other;
    const width = Math.max(5, (total / largest) * 100);
    return `
      <div class="category-row">
        <div class="category-meta">
          <span class="category-name"><span class="category-dot" style="--category-color:${color}"></span>${escapeHTML(category)}</span>
          <span class="category-value">${formatMoney(total)}</span>
        </div>
        <div class="category-track" role="img" aria-label="${escapeHTML(category)}: ${Math.round(width)}% of the highest spending category">
          <div class="category-fill" style="--fill:${width}%;--category-color:${color}"></div>
        </div>
      </div>`;
  }).join("");
}

function renderTransactions(monthTransactions) {
  const visibleTransactions = monthTransactions
    .filter((transaction) => activeFilter === "all" || transaction.type === activeFilter)
    .sort((first, second) => second.date.localeCompare(first.date) || second.id.localeCompare(first.id));

  transactionCount.textContent = String(monthTransactions.length);
  if (visibleTransactions.length === 0) {
    const isFiltered = monthTransactions.length > 0;
    transactionList.innerHTML = `
      <div class="empty-state">
        <div>
          <span class="empty-icon" aria-hidden="true">
            <svg viewBox="0 0 20 20"><path d="M5 4h10v12H5zM8 8h4M8 11h4"/></svg>
          </span>
          <h3>${isFiltered ? "Nothing in this filter" : "A fresh start"}</h3>
          <p>${isFiltered ? "Try another filter to see your activity." : "Add a transaction to see where your money goes."}</p>
        </div>
      </div>`;
    return;
  }

  transactionList.innerHTML = visibleTransactions.map((transaction) => {
    const isIncome = transaction.type === "income";
    const icon = expenseIcons[transaction.category] || expenseIcons.Other;
    const color = categoryColors[transaction.category] || categoryColors.Other;
    const formattedDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" })
      .format(new Date(`${transaction.date}T12:00:00`));

    return `
      <article class="transaction-row">
        <span class="transaction-icon" aria-hidden="true" style="--icon-bg:${color}20;--icon-color:${color}">${escapeHTML(icon)}</span>
        <div class="transaction-details">
          <h3 class="transaction-title">${escapeHTML(transaction.description)}</h3>
          <div class="transaction-meta">
            <time datetime="${escapeHTML(transaction.date)}">${formattedDate}</time>
            <span class="transaction-category">${escapeHTML(transaction.category)}</span>
          </div>
        </div>
        <span class="transaction-amount${isIncome ? " is-income" : ""}">${isIncome ? "+" : "−"}${formatMoney(transaction.amount)}</span>
        <button class="delete-button" type="button" data-delete="${escapeHTML(transaction.id)}" aria-label="Delete ${escapeHTML(transaction.description)}">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2m3 0-.7 10H5.7L5 6m3 3v4m4-4v4"/></svg>
        </button>
      </article>`;
  }).join("");
}

function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function render() {
  const monthTransactions = selectedMonthTransactions();
  renderSummary(monthTransactions);
  renderTransactions(monthTransactions);
}

function updateCategories() {
  const type = form.elements.type.value;
  const categories = type === "income" ? incomeCategories : expenseCategories;
  categorySelect.innerHTML = categories.map((category) => `<option value="${category}">${category}</option>`).join("");
}

document.querySelector("#open-dialog").addEventListener("click", () => {
  form.reset();
  dateInput.value = localDateString();
  formError.hidden = true;
  updateCategories();
  dialog.showModal();
  descriptionInput.focus();
});

document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});

form.querySelectorAll('input[name="type"]').forEach((input) => {
  input.addEventListener("change", updateCategories);
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const amount = Number(amountInput.value);
  const description = descriptionInput.value.trim();
  if (!description || !Number.isFinite(amount) || amount <= 0 || !dateInput.value) {
    formError.textContent = "Add a description, a valid amount, and a date.";
    formError.hidden = false;
    return;
  }

  const transaction = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    description,
    amount: Math.round(amount * 100) / 100,
    type: form.elements.type.value,
    category: categorySelect.value,
    date: dateInput.value
  };
  const updatedTransactions = [...transactions, transaction];
  if (!saveTransactions(updatedTransactions)) return;

  transactions = updatedTransactions;
  monthSelect.value = monthKey(transaction.date);
  activeFilter = "all";
  document.querySelectorAll(".filter-button").forEach((button) => {
    const isActive = button.dataset.filter === activeFilter;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });
  render();
  dialog.close();
});

transactionList.addEventListener("click", (event) => {
  const deleteButton = event.target.closest("[data-delete]");
  if (!deleteButton) return;
  const updatedTransactions = transactions.filter((transaction) => transaction.id !== deleteButton.dataset.delete);
  if (!saveTransactions(updatedTransactions)) return;
  transactions = updatedTransactions;
  render();
});

document.querySelectorAll(".filter-button").forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter-button").forEach((filterButton) => {
      const isActive = filterButton === button;
      filterButton.classList.toggle("is-active", isActive);
      filterButton.setAttribute("aria-pressed", String(isActive));
    });
    renderTransactions(selectedMonthTransactions());
  });
});

monthSelect.addEventListener("change", render);

populateMonths();
updateCategories();
render();
