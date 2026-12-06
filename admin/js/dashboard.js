// MIZUMI AQUATICS — ADMIN DASHBOARD
"use strict";

const API_URL = "http://localhost:5000/api/v1";
const TOKEN_KEY = "mizumiAdminToken";
const EMAIL_KEY = "mizumiAdminEmail";
const token = sessionStorage.getItem(TOKEN_KEY);
const email = sessionStorage.getItem(EMAIL_KEY);

if (!token) window.location.replace("login.html");

const $ = selector => document.querySelector(selector);
const state = { range: 7, metric: "orders", insights: null };

const adminEmailElement = $("#adminEmail");
if (adminEmailElement && email) adminEmailElement.textContent = email;

const currentDateElement = $("#currentDate");
if (currentDateElement) {
    currentDateElement.textContent = new Intl.DateTimeFormat("en-IN", {
        day: "numeric", month: "long", year: "numeric"
    }).format(new Date());
}

async function apiRequest(endpoint) {
    const response = await fetch(`${API_URL}${endpoint}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }
    });
    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
        sessionStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(EMAIL_KEY);
        window.location.replace("login.html");
        throw new Error("Your session has expired.");
    }
    if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load dashboard data.");
    }
    return data;
}

function formatMoney(value) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency", currency: "INR", maximumFractionDigits: 0
    }).format(Number(value) || 0);
}

function formatShortDate(dateKey) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" })
        .format(new Date(year, month - 1, day));
}

function getDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function completeDailySeries(daily, days) {
    if (days === "lifetime") {
        return (daily || []).map(item => ({
            date: item.date,
            orders: Number(item.orders) || 0,
            sales: Number(item.sales) || 0
        }));
    }
    const lookup = new Map((daily || []).map(item => [item.date, item]));
    const result = [];
    const today = new Date();
    for (let offset = days - 1; offset >= 0; offset--) {
        const date = new Date(today);
        date.setDate(today.getDate() - offset);
        const key = getDateKey(date);
        const item = lookup.get(key);
        result.push({
            date: key,
            orders: Number(item?.orders) || 0,
            sales: Number(item?.sales) || 0
        });
    }
    return result;
}

function renderInsightsChart() {
    const container = $("#businessInsightsChart");
    const data = state.insights;
    if (!container || !data) return;

    const series = completeDailySeries(data.daily, state.range);
    if (!series.length) {
        container.innerHTML = '<div class="insights-loading">No order history available yet.</div>';
        return;
    }
    const values = series.map(item => state.metric === "orders" ? item.orders : item.sales);
    const maxValue = Math.max(1, ...values);
    const ceiling = state.metric === "sales"
        ? Math.ceil(maxValue / (Math.pow(10, Math.max(0, Math.floor(Math.log10(maxValue)) - 1)))) *
          Math.pow(10, Math.max(0, Math.floor(Math.log10(maxValue)) - 1))
        : Math.max(1, Math.ceil(maxValue / 4) * 4);

    const width = 820, height = 260;
    const left = 54, right = 18, top = 18, bottom = 42;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const points = series.map((item, index) => {
        const x = left + (series.length === 1 ? plotWidth / 2 : index * plotWidth / (series.length - 1));
        const value = state.metric === "orders" ? item.orders : item.sales;
        const y = top + plotHeight - (value / ceiling) * plotHeight;
        return { x, y, value, date: item.date };
    });

    const line = points.map((point, index) => `${index ? "L" : "M"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
    const area = `${line} L ${points[points.length - 1].x.toFixed(1)} ${(top + plotHeight).toFixed(1)} L ${points[0].x.toFixed(1)} ${(top + plotHeight).toFixed(1)} Z`;
    const grid = Array.from({ length: 5 }, (_, index) => {
        const value = ceiling * (4 - index) / 4;
        const y = top + index * plotHeight / 4;
        const label = state.metric === "sales"
            ? formatMoney(value).replace("₹", "₹")
            : Math.round(value).toString();
        return `<line x1="${left}" y1="${y}" x2="${width - right}" y2="${y}" class="chart-grid-line"/><text x="${left - 10}" y="${y + 4}" text-anchor="end" class="chart-axis-label">${label}</text>`;
    }).join("");

    const labelStep = state.range === "lifetime" ? 1 : state.range === 7 ? 1 : 5;
    const xLabels = points.map((point, index) => {
        if (index % labelStep !== 0 && index !== points.length - 1) return "";
        return `<text x="${point.x}" y="${height - 12}" text-anchor="middle" class="chart-axis-label">${state.range === "lifetime" ? new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" }).format(new Date(point.date + "T06:00:00+05:30")) : formatShortDate(point.date)}</text>`;
    }).join("");

    const dots = points.map(point =>
        `<circle cx="${point.x}" cy="${point.y}" r="4" class="chart-point"><title>${state.range === "lifetime" ? new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date(point.date + "T06:00:00+05:30")) : formatShortDate(point.date)}: ${state.metric === "sales" ? formatMoney(point.value) : point.value + " orders"}</title></circle>`
    ).join("");

    container.innerHTML = `
        <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${state.range === "lifetime" ? "Monthly lifetime" : `Daily ${state.metric} trend for the last ${state.range} days`}">
            ${grid}
            <path d="${area}" class="chart-area"></path>
            <path d="${line}" class="chart-line"></path>
            ${dots}
            ${xLabels}
        </svg>
        ${values.every(value => value === 0) ? '<p class="chart-no-data">No activity recorded in this period yet.</p>' : ""}
    `;
    $("#insightsChartTitle").textContent = state.metric === "sales" ? "Sales" : "Orders";
}

function renderDashboardStats(stats) {
    $("#pendingOrdersCount").textContent = stats.pendingOrders ?? 0;
    $("#outOfStockCount").textContent = stats.outOfStockProducts ?? 0;
    $("#lowStockCount").textContent = stats.lowStockProducts ?? 0;

    // Shipping-label generation is not integrated yet. Do not show dispatch-ready
    // orders as downloadable labels when no label file can actually be generated.
    $("#downloadLabelsCount").textContent = "0";

    state.insights = stats.insights || null;
    if (state.insights) {
        $("#insightsTotalOrders").textContent = state.insights.totalOrders ?? 0;
        $("#insightsPaidOrders").textContent = state.insights.paidOrders ?? 0;
        $("#insightsTotalSales").textContent = formatMoney(state.insights.sales);
        $("#insightsCancelledOrders").textContent = state.insights.cancelledOrders ?? 0;
        $("#insightsDateRange").textContent = state.range === "lifetime" ? "Monthly performance since the first recorded order" : `Daily performance over the last ${state.range} days`;
        renderInsightsChart();
    }
}

async function loadDashboard() {
    $("#businessInsightsChart").innerHTML = '<div class="insights-loading">Loading business insights…</div>';
    try {
        const data = await apiRequest(`/orders/stats?range=${encodeURIComponent(state.range)}`);
        renderDashboardStats(data.stats || {});
    } catch (error) {
        console.error("Dashboard loading error:", error);
        ["#pendingOrdersCount", "#outOfStockCount", "#lowStockCount"].forEach(id => {
            const element = $(id);
            if (element) element.textContent = "—";
        });
        $("#businessInsightsChart").innerHTML = '<div class="insights-error">Business insights could not be loaded. Refresh the page or check the backend connection.</div>';
    }
}

document.querySelectorAll("[data-insights-range]").forEach(button => {
    button.addEventListener("click", () => {
        state.range = button.dataset.insightsRange === "lifetime" ? "lifetime" : Number(button.dataset.insightsRange) === 30 ? 30 : 7;
        document.querySelectorAll("[data-insights-range]").forEach(item =>
            item.classList.toggle("active", item === button)
        );
        loadDashboard();
    });
});

document.querySelectorAll("[data-insights-metric]").forEach(button => {
    button.addEventListener("click", () => {
        state.metric = button.dataset.insightsMetric === "sales" ? "sales" : "orders";
        document.querySelectorAll("[data-insights-metric]").forEach(item =>
            item.classList.toggle("active", item === button)
        );
        renderInsightsChart();
    });
});

const logoutButton = $("#logoutButton");
logoutButton?.addEventListener("click", () => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    window.location.replace("login.html");
});

const adminSidebar = $("#adminSidebar");
const sidebarBackdrop = $("#sidebarBackdrop");
const mobileMenuButton = $("#mobileMenuButton");

function closeSidebar() {
    adminSidebar?.classList.remove("open");
    sidebarBackdrop?.classList.remove("show");
    mobileMenuButton?.setAttribute("aria-expanded", "false");
}

mobileMenuButton?.addEventListener("click", () => {
    const open = adminSidebar?.classList.toggle("open");
    sidebarBackdrop?.classList.toggle("show", Boolean(open));
    mobileMenuButton.setAttribute("aria-expanded", String(Boolean(open)));
});
sidebarBackdrop?.addEventListener("click", closeSidebar);

if (token) loadDashboard();
