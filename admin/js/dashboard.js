// MIZUMI AQUATICS — ADMIN DASHBOARD
"use strict";

const API_URL = "http://localhost:5000/api/v1";
const TOKEN_KEY = "mizumiAdminToken";
const EMAIL_KEY = "mizumiAdminEmail";
const token = sessionStorage.getItem(TOKEN_KEY);
const email = sessionStorage.getItem(EMAIL_KEY);

if (!token) window.location.replace("login.html");

const $ = selector => document.querySelector(selector);
const state = { range: 7, metric: "sales", insights: null, summaryRange: "today", summaryDate: "" };

const adminEmailElement = $("#adminEmail");
if (adminEmailElement && email) adminEmailElement.textContent = email;

const summaryRangeSelect = $("#dashboardSummaryRange");
const summaryDateInput = $("#dashboardSummaryDate");
const summaryLabel = $("#dashboardSummaryLabel");

function formatLongDate(value) {
    const date = value ? new Date(`${value}T12:00:00`) : new Date();
    return new Intl.DateTimeFormat("en-IN", {
        day: "numeric", month: "long", year: "numeric"
    }).format(date);
}

function updateSummaryDateControls() {
    const isSpecificDate = state.summaryRange === "date";
    if (summaryDateInput) {
        summaryDateInput.hidden = !isSpecificDate;
        summaryDateInput.max = getDateKey(new Date());
        if (isSpecificDate && !summaryDateInput.value) {
            summaryDateInput.value = getDateKey(new Date());
            state.summaryDate = summaryDateInput.value;
        }
    }
    if (summaryLabel) {
        const labels = {
            today: formatLongDate(),
            "30d": "Last 30 days",
            "6m": "Last 6 months",
            "1y": "Last year",
            date: state.summaryDate ? formatLongDate(state.summaryDate) : "Select a date"
        };
        summaryLabel.textContent = labels[state.summaryRange] || "Today";
    }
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

    const width = 820, height = 320;
    const left = 54, right = 18, top = 22, bottom = 38;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const points = series.map((item, index) => {
        const x = left + (series.length === 1 ? plotWidth / 2 : index * plotWidth / (series.length - 1));
        const value = state.metric === "orders" ? item.orders : item.sales;
        const y = top + plotHeight - (value / ceiling) * plotHeight;
        return { x, y, value, date: item.date };
    });

    // Smooth cubic curves reproduce the Metis area-chart treatment while
    // keeping every plotted value tied to the real MIZUMI analytics response.
    const line = points.reduce((path, point, index) => {
        if (index === 0) return `M ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
        const previous = points[index - 1];
        const midpoint = (previous.x + point.x) / 2;
        return `${path} C ${midpoint.toFixed(1)} ${previous.y.toFixed(1)}, ${midpoint.toFixed(1)} ${point.y.toFixed(1)}, ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
    }, "");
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
            <defs>
                <linearGradient id="mizumiRevenueAreaGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#5278ad" stop-opacity=".24"></stop>
                    <stop offset="100%" stop-color="#5278ad" stop-opacity=".025"></stop>
                </linearGradient>
            </defs>
            ${grid}
            <path d="${area}" class="chart-area"></path>
            <path d="${line}" class="chart-line"></path>
            ${dots}
            ${xLabels}
        </svg>
        ${values.every(value => value === 0) ? '<p class="chart-no-data">No activity recorded in this period yet.</p>' : ""}
    `;

    // Metis-style hover interaction: snap to the nearest real data point,
    // draw a vertical guide and show its date/value in a floating tooltip.
    const chartSvg = container.querySelector("svg");
    if (chartSvg) {
        const svgNS = "http://www.w3.org/2000/svg";
        const hoverGuide = document.createElementNS(svgNS, "line");
        hoverGuide.setAttribute("class", "chart-hover-guide");
        hoverGuide.setAttribute("y1", String(top));
        hoverGuide.setAttribute("y2", String(top + plotHeight));
        hoverGuide.setAttribute("visibility", "hidden");

        const hoverDot = document.createElementNS(svgNS, "circle");
        hoverDot.setAttribute("class", "chart-hover-dot");
        hoverDot.setAttribute("r", "5.5");
        hoverDot.setAttribute("visibility", "hidden");

        chartSvg.append(hoverGuide, hoverDot);

        let tooltip = container.querySelector(".chart-hover-tooltip");
        if (!tooltip) {
            tooltip = document.createElement("div");
            tooltip.className = "chart-hover-tooltip";
            tooltip.setAttribute("role", "status");
            tooltip.setAttribute("aria-live", "polite");
            container.appendChild(tooltip);
        }

        const hideHover = () => {
            hoverGuide.setAttribute("visibility", "hidden");
            hoverDot.setAttribute("visibility", "hidden");
            tooltip.classList.remove("is-visible");
        };

        chartSvg.addEventListener("pointermove", event => {
            const bounds = chartSvg.getBoundingClientRect();
            if (!bounds.width || !bounds.height) return;

            const pointerX = (event.clientX - bounds.left) / bounds.width * width;
            const clampedX = Math.max(left, Math.min(width - right, pointerX));
            const nearest = points.reduce((best, point, index) =>
                Math.abs(point.x - clampedX) < Math.abs(points[best].x - clampedX) ? index : best, 0
            );
            const point = points[nearest];

            hoverGuide.setAttribute("x1", String(point.x));
            hoverGuide.setAttribute("x2", String(point.x));
            hoverGuide.setAttribute("visibility", "visible");
            hoverDot.setAttribute("cx", String(point.x));
            hoverDot.setAttribute("cy", String(point.y));
            hoverDot.setAttribute("visibility", "visible");

            const dateLabel = state.range === "lifetime"
                ? new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric" }).format(new Date(point.date + "T06:00:00+05:30"))
                : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(point.date + "T06:00:00"));
            const valueLabel = state.metric === "sales"
                ? formatMoney(point.value)
                : `${Number(point.value).toLocaleString("en-IN")} orders`;

            tooltip.innerHTML = `<span class="chart-tooltip-date">${dateLabel}</span><span class="chart-tooltip-value"><i></i><strong>${state.metric === "sales" ? "Sales" : "Orders"}:</strong><b>${valueLabel}</b></span>`;
            const tooltipLeft = point.x / width * bounds.width;
            const tooltipTop = point.y / height * bounds.height;
            tooltip.style.left = `${tooltipLeft}px`;
            tooltip.style.top = `${tooltipTop}px`;
            tooltip.classList.add("is-visible");
        });

        chartSvg.addEventListener("pointerleave", hideHover);
        chartSvg.addEventListener("pointercancel", hideHover);
    }

    $("#insightsChartTitle").textContent = state.metric === "sales" ? "Sales" : "Orders";
    const chartTotal = $("#salesChartTotal");
    if (chartTotal) chartTotal.textContent = state.metric === "sales" ? formatMoney(data.sales) : Number(data.totalOrders || 0).toLocaleString("en-IN");
    const footnote = $("#salesChartFootnote");
    if (footnote) footnote.textContent = state.metric === "sales" ? "Paid orders only" : "All order statuses";
    const legendLabel = $("#revenueLegendLabel");
    if (legendLabel) legendLabel.textContent = state.metric === "sales" ? "Sales" : "Orders";
}

function renderDashboardStats(stats) {
    $("#pendingOrdersCount").textContent = stats.pendingOrders ?? 0;
    $("#pendingOrdersQuick").textContent = stats.pendingOrders ?? 0;
    $("#outOfStockCount").textContent = stats.outOfStockProducts ?? 0;
    $("#lowStockCount").textContent = stats.lowStockProducts ?? 0;

    const summary = stats.summary || stats;
    $("#dashboardRevenue").textContent = formatMoney(summary.revenue);
    $("#dashboardOrders").textContent = Number(summary.totalOrders || 0).toLocaleString("en-IN");
    $("#dashboardPaidOrders").textContent = Number(summary.paidOrders || 0).toLocaleString("en-IN");
    const stockAlerts = Number(stats.outOfStockProducts || 0) + Number(stats.lowStockProducts || 0);
    $("#dashboardStockAlerts").textContent = stockAlerts.toLocaleString("en-IN");
    $("#dashboardStockNote").textContent = `${Number(stats.outOfStockProducts || 0)} out of stock · ${Number(stats.lowStockProducts || 0)} low stock`;

    state.insights = stats.insights || null;
    if (state.insights) {
        $("#insightsDateRange").textContent = state.range === "lifetime"
            ? "Monthly performance since the first recorded order"
            : `Daily performance over the last ${state.range} days`;
        renderInsightsChart();
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

function formatOrderDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(date);
}

function renderRecentOrders(orders) {
    const body = $("#dashboardRecentOrders");
    if (!body) return;
    if (!orders.length) {
        body.innerHTML = '<tr><td colspan="5" class="dashboard-table-state">No orders have been placed yet.</td></tr>';
        return;
    }
    body.innerHTML = orders.slice(0, 5).map(order => {
        const status = String(order.orderStatus || "pending").toLowerCase();
        return `<tr>
            <td><strong>${escapeHTML(order.orderNumber || "Order")}</strong></td>
            <td>${escapeHTML(order.customer?.name || "Customer")}</td>
            <td>${formatOrderDate(order.createdAt)}</td>
            <td><strong>${formatMoney(order.total)}</strong></td>
            <td><span class="dashboard-order-status ${escapeHTML(status)}">${escapeHTML(status)}</span></td>
        </tr>`;
    }).join("");
}

function resolveProductImage(image) {
    const value = String(image || "").trim();
    if (!value) return "";
    if (/^https?:\/\//i.test(value)) return value;
    const origin = API_URL.replace(/\/api\/v1\/?$/, "");
    return value.startsWith("/") ? origin + value : origin + "/" + value.replace(/^\.\//, "");
}

function renderRecentProducts(products) {
    const container = $("#dashboardTopProducts");
    if (!container) return;
    if (!products.length) {
        container.innerHTML = '<div class="dashboard-table-state">No active products found.</div>';
        return;
    }
    container.innerHTML = products.slice(0, 5).map(product => {
        const image = resolveProductImage(product.image);
        const visual = image
            ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(product.name || "Product")}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.hidden=false">`
            : "";
        return `<a class="dashboard-product-item" href="products.html">
            <span class="dashboard-product-thumb">${visual}<span class="dashboard-product-placeholder" ${image ? "hidden" : ""}>◈</span></span>
            <span class="dashboard-product-info"><strong>${escapeHTML(product.name || "Product")}</strong><small>${escapeHTML(product.category || "Uncategorised")}</small></span>
            <span class="dashboard-product-price">${formatMoney(product.price)}</span>
        </a>`;
    }).join("");
}

async function loadDashboardCollections() {
    const ordersTarget = $("#dashboardRecentOrders");
    const productsTarget = $("#dashboardTopProducts");
    try {
        const [ordersResult, productsResult] = await Promise.all([
            apiRequest("/orders?limit=5&page=1"),
            apiRequest("/products?limit=4&page=1&sort=newest")
        ]);
        renderRecentOrders(Array.isArray(ordersResult.orders) ? ordersResult.orders : []);
        renderRecentProducts(Array.isArray(productsResult.products) ? productsResult.products : []);
    } catch (error) {
        console.error("Dashboard collections error:", error);
        if (ordersTarget) ordersTarget.innerHTML = '<tr><td colspan="5" class="dashboard-table-state">Recent orders could not be loaded.</td></tr>';
        if (productsTarget) productsTarget.innerHTML = '<div class="dashboard-table-state">Products could not be loaded.</div>';
    }
}

async function loadDashboard() {
    $("#businessInsightsChart").innerHTML = '<div class="insights-loading">Loading sales overview…</div>';
    try {
        const params = new URLSearchParams({
            range: String(state.range),
            summaryRange: state.summaryRange
        });
        if (state.summaryRange === "date" && state.summaryDate) {
            params.set("summaryDate", state.summaryDate);
        }
        const data = await apiRequest(`/orders/stats?${params.toString()}`);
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

summaryRangeSelect?.addEventListener("change", () => {
    state.summaryRange = summaryRangeSelect.value;
    updateSummaryDateControls();
    loadDashboard();
});

summaryDateInput?.addEventListener("change", () => {
    if (!summaryDateInput.value) return;
    state.summaryDate = summaryDateInput.value;
    updateSummaryDateControls();
    loadDashboard();
});

updateSummaryDateControls();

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

if (token) {
    loadDashboard();
    loadDashboardCollections();
}
