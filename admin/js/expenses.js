"use strict";

const EXPENSE_API = "http://localhost:5000/api/v1";
const EXPENSE_TOKEN_KEY = "mizumiAdminToken";
const expenseState = { page: 1, totalPages: 1, limit: 20, from: "", to: "", status: "" };
const expense$ = selector => document.querySelector(selector);
const expenseMoney = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value) || 0);
const expenseEscape = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;" })[char]);

function expenseAuth() {
    const token = sessionStorage.getItem(EXPENSE_TOKEN_KEY);
    if (!token) { window.location.href = "login.html"; return false; }
    const email = sessionStorage.getItem("mizumiAdminEmail");
    if (email) expense$("#adminUserName").textContent = email;
    return true;
}

async function expenseRequest(path, options = {}) {
    const token = sessionStorage.getItem(EXPENSE_TOKEN_KEY);
    const headers = { Authorization: `Bearer ${token}`, ...(options.headers || {}) };
    if (options.body && !(options.body instanceof FormData)) headers["Content-Type"] = "application/json";
    const response = await fetch(`${EXPENSE_API}${path}`, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
        sessionStorage.removeItem(EXPENSE_TOKEN_KEY);
        sessionStorage.removeItem("mizumiAdminEmail");
        window.location.href = "login.html";
        throw new Error("Your admin session has expired.");
    }
    if (!response.ok || data.success === false) throw new Error(data.message || `Request failed (${response.status}).`);
    return data;
}

function expenseToast(message, isError = false) {
    const toast = expense$("#expenseToast");
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("show");
    window.setTimeout(() => toast.classList.remove("show"), 3200);
}

function expenseDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("en-IN", { day:"2-digit", month:"short", year:"numeric" }).format(date);
}

async function loadExpenses() {
    const params = new URLSearchParams({ page: String(expenseState.page), limit: String(expenseState.limit) });
    if (expenseState.from) params.set("from", expenseState.from);
    if (expenseState.to) params.set("to", expenseState.to);
    if (expenseState.status) params.set("paymentStatus", expenseState.status);
    expense$("#expenseTableBody").innerHTML = '<tr><td colspan="7" class="expense-empty">Loading expenses…</td></tr>';
    try {
        const data = await expenseRequest(`/expenses?${params}`);
        expenseState.totalPages = Math.max(1, data.pagination?.totalPages || 1);
        expense$("#expenseTotal").textContent = expenseMoney(data.summary?.totalExpense);
        expense$("#expensePaid").textContent = expenseMoney(data.summary?.paidExpense);
        expense$("#expenseUnpaid").textContent = expenseMoney(data.summary?.unpaidExpense);
        expense$("#expensePageInfo").textContent = `Page ${data.pagination.page} of ${expenseState.totalPages} · ${data.pagination.total} records`;
        expense$("#expensePrevPage").disabled = expenseState.page <= 1;
        expense$("#expenseNextPage").disabled = expenseState.page >= expenseState.totalPages;

        if (!data.expenses?.length) {
            expense$("#expenseTableBody").innerHTML = '<tr><td colspan="7" class="expense-empty">No expenses found for this filter.</td></tr>';
            return;
        }
        expense$("#expenseTableBody").innerHTML = data.expenses.map(item => `
            <tr>
                <td><span class="expense-title">${expenseEscape(item.description)}</span><span class="expense-subtext">${expenseEscape(item.vendor || item.reference || item.expenseNumber)}</span></td>
                <td>${expenseEscape(item.category)}</td>
                <td>${expenseDate(item.incurredDate)}</td>
                <td>${expenseDate(item.paidDate)}</td>
                <td><strong>${expenseMoney(item.amount)}</strong><span class="expense-subtext">Paid: ${expenseMoney(item.paidAmount)}</span></td>
                <td><span class="expense-status ${expenseEscape(item.paymentStatus)}">${expenseEscape(item.paymentStatus.replaceAll("_"," "))}</span></td>
                <td>${expenseEscape(item.source === "csv_import" ? "CSV import" : "Manual")}</td>
            </tr>`).join("");
    } catch (error) {
        expense$("#expenseTableBody").innerHTML = `<tr><td colspan="7" class="expense-empty">${expenseEscape(error.message)}</td></tr>`;
    }
}

function setExpenseDateDefaults() {
    const today = new Date();
    const local = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0,10);
    expense$('input[name="incurredDate"]').value = local;
    expense$('input[name="paidDate"]').value = local;
}

expense$("#expenseForm").addEventListener("submit", async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    values.amount = Number(values.amount);
    if (values.paymentStatus === "unpaid") {
        values.paidDate = "";
        values.paidAmount = 0;
    }
    if (values.paymentStatus === "paid" && !values.paidDate) {
        expense$("#expenseFormMessage").textContent = "Enter the paid date for a paid expense.";
        return;
    }
    const button = expense$("#saveExpenseBtn");
    button.disabled = true;
    button.textContent = "Saving…";
    expense$("#expenseFormMessage").textContent = "";
    try {
        await expenseRequest("/expenses", { method:"POST", body:JSON.stringify(values) });
        form.reset();
        setExpenseDateDefaults();
        expense$("#expenseFormMessage").textContent = "Expense saved successfully.";
        expenseToast("Expense recorded.");
        expenseState.page = 1;
        await loadExpenses();
    } catch (error) {
        expense$("#expenseFormMessage").textContent = error.message;
    } finally {
        button.disabled = false;
        button.textContent = "Save expense";
    }
});

expense$("#csvFile").addEventListener("change", event => {
    expense$("#csvFileName").textContent = event.target.files[0]?.name || "Choose a .csv file";
});

expense$("#csvImportForm").addEventListener("submit", async event => {
    event.preventDefault();
    const file = expense$("#csvFile").files[0];
    if (!file) return;
    const button = expense$("#importCsvBtn");
    button.disabled = true;
    button.textContent = "Importing…";
    expense$("#csvImportResult").textContent = "Validating CSV rows…";
    try {
        const formData = new FormData();
        formData.append("file", file);
        const data = await expenseRequest("/expenses/import", { method:"POST", body:formData });
        const summary = data.summary || {};
        expense$("#csvImportResult").textContent =
            `Imported: ${summary.imported || 0} · Duplicates skipped: ${summary.duplicatesSkipped || 0} · Invalid rows: ${summary.invalidRows || 0}` +
            (data.errors?.length ? "\n" + data.errors.slice(0,12).map(item => `Row ${item.row}: ${item.message}`).join("\n") : "");
        expenseToast("CSV import processed.");
        expense$("#csvImportForm").reset();
        expense$("#csvFileName").textContent = "Choose a .csv file";
        expenseState.page = 1;
        await loadExpenses();
    } catch (error) {
        expense$("#csvImportResult").textContent = error.message;
        expenseToast(error.message, true);
    } finally {
        button.disabled = false;
        button.textContent = "Validate and import";
    }
});

expense$("#applyExpenseFilters").addEventListener("click", () => {
    expenseState.from = expense$("#expenseFrom").value;
    expenseState.to = expense$("#expenseTo").value;
    expenseState.status = expense$("#expenseStatusFilter").value;
    if (expenseState.from && expenseState.to && expenseState.from > expenseState.to) {
        expenseToast("From date must be before To date.", true);
        return;
    }
    expenseState.page = 1;
    loadExpenses();
});
expense$("#refreshExpensesBtn").addEventListener("click", loadExpenses);
expense$("#expensePrevPage").addEventListener("click", () => { if (expenseState.page > 1) { expenseState.page--; loadExpenses(); } });
expense$("#expenseNextPage").addEventListener("click", () => { if (expenseState.page < expenseState.totalPages) { expenseState.page++; loadExpenses(); } });
expense$("#logoutBtn").addEventListener("click", () => {
    sessionStorage.removeItem(EXPENSE_TOKEN_KEY);
    sessionStorage.removeItem("mizumiAdminEmail");
    window.location.href = "login.html";
});
expense$("#sidebarToggle")?.addEventListener("click", () => {
    expense$("#adminSidebar").classList.toggle("open");
});
if (expenseAuth()) {
    setExpenseDateDefaults();
    loadExpenses();
}
