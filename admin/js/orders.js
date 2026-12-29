
/* =========================================================
   MIZUMI AQUATICS — ADMIN ORDERS MANAGEMENT
   Vanilla JavaScript + Express API
   ========================================================= */

"use strict";

/* =========================================================
   CONFIGURATION
   ========================================================= */

const ORDERS_CONFIG = {
    apiBaseUrl: window.MIZUMI_API_BASE_URL,
    tokenKey: "mizumiAdminToken",
    emailKey: "mizumiAdminEmail",
    pageSize: 10,
    bulkFetchSize: 100,
    currency: "INR",
    locale: "en-IN"
};

const ORDER_STATUSES = [
    "pending",
    "confirmed",
    "processing",
    "shipped",
    "delivered",
    "cancelled"
];

const ORDER_TRANSITIONS = {
    pending: ["processing", "cancelled"],
    // Allow orders placed before this workflow change to finish normally.
    confirmed: ["processing", "shipped", "cancelled"],
    processing: ["shipped", "cancelled"],
    shipped: ["delivered"],
    delivered: [],
    cancelled: []
};

/* =========================================================
   STATE
   ========================================================= */

const ordersState = {
    orders: [],
    currentPage: 1,
    totalPages: 1,
    totalOrders: 0,

    status: "pending",
    search: "",
    dateFilter: "all",

    selectedOrder: null,
    pendingStatus: null,
    shippingSettings: null,

    selectedOrderIds: new Set(),

    loading: false,
    bulkProcessing: false
};

/* =========================================================
   DOM HELPERS
   ========================================================= */

const $ = (selector) => document.querySelector(selector);

const $$ = (selector) => document.querySelectorAll(selector);

const ordersMoney = (amount) => {
    return new Intl.NumberFormat(ORDERS_CONFIG.locale, {
        style: "currency",
        currency: ORDERS_CONFIG.currency,
        maximumFractionDigits: 2
    }).format(Number(amount) || 0);
};

const ordersEscape = (value = "") => {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
};

const ordersDate = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    }).format(date);
};

const ordersDateTime = (value) => {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    }).format(date);
};

const ordersStatusLabel = (status) => {
    const labels = {
        processing: "Ready to Ship",
        shipped: "Dispatched"
    };
    if (labels[status]) return labels[status];
    return String(status || "")
        .replaceAll("_", " ")
        .replace(/\b\w/g, char => char.toUpperCase());
};

const ordersStatusBadge = (status) => {
    const safeStatus = ORDER_STATUSES.includes(status)
        ? status
        : "pending";

    return `
        <span class="order-status-badge ${safeStatus}">
            ${ordersEscape(ordersStatusLabel(safeStatus))}
        </span>
    `;
};

const ordersPaymentBadge = (status) => {
    const allowed = ["pending", "paid", "failed", "refunded"];

    const safeStatus = allowed.includes(status)
        ? status
        : "pending";

    return `
        <span class="order-payment-badge ${safeStatus}">
            ${ordersEscape(ordersStatusLabel(safeStatus))}
        </span>
    `;
};

const getOrderId = (order) => {
    return String(order?._id || order?.id || "");
};

/* =========================================================
   AUTHENTICATION
   ========================================================= */

function getOrdersToken() {
    return sessionStorage.getItem(ORDERS_CONFIG.tokenKey);
}

function checkOrdersAuthentication() {
    const token = getOrdersToken();

    if (!token) {
        window.location.href = "login.html";
        return false;
    }

    const email = sessionStorage.getItem(ORDERS_CONFIG.emailKey);
    const userElement = $("#adminUserName");

    if (userElement && email) {
        userElement.textContent = email;
    }

    return true;
}

/* =========================================================
   API HELPER
   ========================================================= */

async function ordersApi(endpoint, options = {}) {
    const token = getOrdersToken();

    if (!token) {
        window.location.href = "login.html";
        throw new Error("Your session has expired. Please log in again.");
    }

    const headers = {
        Authorization: `Bearer ${token}`,
        ...(options.headers || {})
    };

    if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
    }

    let response;

    try {
        response = await fetch(
            `${ORDERS_CONFIG.apiBaseUrl}${endpoint}`,
            {
                ...options,
                headers
            }
        );
    } catch (error) {
        throw new Error(
            "Unable to connect to the server. Check whether your backend is running."
        );
    }

    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
        sessionStorage.removeItem(ORDERS_CONFIG.tokenKey);
        sessionStorage.removeItem(ORDERS_CONFIG.emailKey);

        window.location.href = "login.html";

        throw new Error("Session expired. Please log in again.");
    }

    if (!response.ok || data.success === false) {
        throw new Error(
            data.message || `Request failed (${response.status}).`
        );
    }

    return data;
}

/* =========================================================
   TOAST NOTIFICATIONS
   ========================================================= */

let ordersToastTimer;

function showOrdersToast(message, type = "success") {
    const toast = $("#ordersToast");
    const messageElement = $("#ordersToastMessage");

    if (!toast || !messageElement) {
        console[type === "error" ? "error" : "log"](message);
        return;
    }

    messageElement.textContent = message;

    const icon = toast.querySelector("i");

    if (icon) {
        icon.className = type === "error"
            ? "fa-solid fa-circle-exclamation"
            : "fa-solid fa-circle-check";
    }

    toast.classList.toggle("error", type === "error");
    toast.classList.add("show");

    clearTimeout(ordersToastTimer);

    ordersToastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3500);
}

/* =========================================================
   DATE FILTER
   ========================================================= */

function getOrdersDateRange() {
    const now = new Date();

    const start = new Date(now);
    const end = new Date(now);

    if (ordersState.dateFilter === "today") {
        // Today's local date.
    } else if (ordersState.dateFilter === "7days") {
        start.setDate(start.getDate() - 6);
    } else if (ordersState.dateFilter === "30days") {
        start.setDate(start.getDate() - 29);
    } else {
        return null;
    }

    const toLocalDateString = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    };

    return {
        startDate: toLocalDateString(start),
        endDate: toLocalDateString(end)
    };
}

/* =========================================================
   FETCH ORDER STATISTICS
   ========================================================= */

async function fetchOrderStats() {
    try {
        const data = await ordersApi("/orders/stats");
        const stats = data.stats || {};

        const setText = (selector, value) => {
            const element = $(selector);
            if (element) element.textContent = value;
        };

        setText("#totalOrdersStat", stats.totalOrders ?? 0);
        setText("#pendingOrdersStat", stats.pendingOrders ?? 0);
        setText("#processingOrdersStat", stats.processingOrders ?? 0);
        setText("#deliveredOrdersStat", stats.deliveredOrders ?? 0);
        setText("#revenueStat", ordersMoney(stats.revenue || 0));
        setText("#sidebarPendingCount", stats.pendingOrders ?? 0);
        setText("#pendingOrdersTabCount", stats.pendingOrders ?? 0);
        setText("#readyToShipOrdersTabCount", stats.processingOrders ?? 0);
        setText("#shippedOrdersTabCount", stats.shippedOrders ?? 0);
        setText("#cancelledOrdersTabCount", stats.cancelledOrders ?? 0);

    } catch (error) {
        console.error("Order statistics error:", error);

        [
            "#totalOrdersStat",
            "#pendingOrdersStat",
            "#processingOrdersStat",
            "#deliveredOrdersStat",
            "#revenueStat"
        ].forEach(selector => {
            const element = $(selector);
            if (element) element.textContent = "—";
        });

        showOrdersToast(error.message, "error");
    }
}

/* =========================================================
   FETCH ORDERS
   ========================================================= */

async function fetchOrders() {
    if (ordersState.loading) return;

    ordersState.loading = true;

    const tableBody = $("#ordersTableBody");
    const refreshButton = $("#refreshOrdersBtn");

    if (tableBody) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="9" class="orders-loading">
                    <i class="fa-solid fa-spinner fa-spin"></i>
                    Loading orders...
                </td>
            </tr>
        `;
    }

    $("#ordersEmptyState")?.classList.add("d-none");

    if (refreshButton) {
        refreshButton.disabled = true;
    }

    try {
        const params = new URLSearchParams({
            page: String(ordersState.currentPage),
            limit: String(ORDERS_CONFIG.pageSize)
        });

        if (ordersState.status !== "all") {
            params.set("status", ordersState.status);
        }

        if (ordersState.search) {
            params.set("search", ordersState.search);
        }

        const dateRange = getOrdersDateRange();

        if (dateRange) {
            params.set("startDate", dateRange.startDate);
            params.set("endDate", dateRange.endDate);
        }

        const data = await ordersApi(
            `/orders?${params.toString()}`
        );

        ordersState.orders = data.orders || [];
        ordersState.totalOrders = Number(data.totalOrders) || 0;
        ordersState.totalPages = Math.max(1, Number(data.totalPages) || 1);
        ordersState.currentPage = Number(data.currentPage) || 1;

        // Remove selections for orders no longer on this page.
        const visibleIds = new Set(
            ordersState.orders.map(getOrderId)
        );

        ordersState.selectedOrderIds.forEach(id => {
            if (!visibleIds.has(id)) {
                ordersState.selectedOrderIds.delete(id);
            }
        });

        renderOrdersTable();
        renderOrdersPagination();
        updateBulkSelectionUI();

    } catch (error) {
        console.error("Fetch orders error:", error);

        if (tableBody) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="9" class="orders-loading">
                        ${ordersEscape(error.message)}
                    </td>
                </tr>
            `;
        }

        showOrdersToast(error.message, "error");

    } finally {
        ordersState.loading = false;

        if (refreshButton) {
            refreshButton.disabled = false;
        }
    }
}

/* =========================================================
   RENDER ORDERS TABLE
   ========================================================= */

function renderOrdersTable() {
    const tableBody = $("#ordersTableBody");
    const emptyState = $("#ordersEmptyState");

    if (!tableBody) return;

    const resultCount = $("#ordersResultCount");
    const allCount = $("#allOrdersCount");

    if (resultCount) {
        resultCount.textContent =
            `${ordersState.totalOrders} order${ordersState.totalOrders === 1 ? "" : "s"}`;
    }

    if (allCount) {
        allCount.textContent = ordersState.totalOrders;
    }

    if (!ordersState.orders.length) {
        tableBody.innerHTML = "";
        emptyState?.classList.remove("d-none");
        return;
    }

    emptyState?.classList.add("d-none");

    tableBody.innerHTML = ordersState.orders.map(order => {
        const orderId = getOrderId(order);
        const customerName = order.customer?.name || "Unknown Customer";
        const customerPhone = order.customer?.phone || "—";

        const itemCount = (order.items || []).reduce(
            (total, item) => total + (Number(item.quantity) || 0),
            0
        );

        const isPending = order.orderStatus === "pending";
        const isSelected = ordersState.selectedOrderIds.has(orderId);

        return `
            <tr>
                <td class="order-select-cell">
                    ${
                        isPending
                            ? `
                                <input
                                    type="checkbox"
                                    class="order-row-checkbox"
                                    data-order-select="${ordersEscape(orderId)}"
                                    aria-label="Select order ${ordersEscape(order.orderNumber || "")}"
                                    ${isSelected ? "checked" : ""}
                                >
                            `
                            : "—"
                    }
                </td>

                <td>
                    <span class="order-number">
                        ${ordersEscape(order.orderNumber || "—")}
                    </span>

                    <span class="order-date-small">
                        ${ordersEscape(ordersDate(order.createdAt))}
                    </span>
                </td>

                <td>
                    <span class="order-customer-name">
                        ${ordersEscape(customerName)}
                    </span>

                    <span class="order-customer-phone">
                        ${ordersEscape(customerPhone)}
                    </span>
                </td>

                <td>
                    ${ordersEscape(ordersDate(order.createdAt))}
                </td>

                <td>
                    <span class="order-items-count">
                        ${itemCount} item${itemCount === 1 ? "" : "s"}
                    </span>
                </td>

                <td>
                    <span class="order-total">
                        ${ordersEscape(ordersMoney(order.total))}
                    </span>
                </td>

                <td>
                    ${ordersPaymentBadge(order.paymentStatus)}
                </td>

                <td>
                    ${ordersStatusBadge(order.orderStatus)}
                </td>

                <td>
                    <button
                        type="button"
                        class="order-view-btn"
                        data-view-order="${ordersEscape(orderId)}"
                    >
                        <i class="fa-regular fa-eye"></i>
                        View
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

/* =========================================================
   PAGINATION
   ========================================================= */

function renderOrdersPagination() {
    const start = ordersState.totalOrders === 0
        ? 0
        : (ordersState.currentPage - 1) * ORDERS_CONFIG.pageSize + 1;

    const end = Math.min(
        ordersState.currentPage * ORDERS_CONFIG.pageSize,
        ordersState.totalOrders
    );

    const info = $("#ordersPaginationInfo");
    const currentPage = $("#ordersCurrentPage");
    const previous = $("#ordersPrevPage");
    const next = $("#ordersNextPage");

    if (info) {
        info.textContent =
            `Showing ${start}–${end} of ${ordersState.totalOrders} orders`;
    }

    if (currentPage) {
        currentPage.textContent = ordersState.currentPage;
    }

    if (previous) {
        previous.disabled = ordersState.currentPage <= 1;
    }

    if (next) {
        next.disabled = ordersState.currentPage >= ordersState.totalPages;
    }
}

/* =========================================================
   STATUS TABS
   ========================================================= */

function setOrdersStatus(status) {
    // "all" is a valid view filter, but not an order lifecycle status.
    if (status !== "all" && !ORDER_STATUSES.includes(status)) {
        return;
    }

    ordersState.status = status;
    ordersState.currentPage = 1;
    ordersState.selectedOrderIds.clear();

    $$(".order-status-tab").forEach(tab => {
        tab.classList.toggle(
            "active",
            tab.dataset.status === status
        );
    });

    const heading = $(".orders-toolbar-heading h2");

    if (heading) {
        heading.textContent = status === "processing"
            ? "Ready to Ship Orders"
            : status === "shipped"
                ? "Dispatched Orders"
                : `${ordersStatusLabel(status)} Orders`;
    }

    updateBulkSelectionUI();
    fetchOrders();
}

/* =========================================================
   SEARCH
   ========================================================= */

let ordersSearchTimer;

function setupOrdersSearch() {
    const input = $("#orderSearchInput");

    if (!input) return;

    input.addEventListener("input", () => {
        clearTimeout(ordersSearchTimer);

        ordersSearchTimer = setTimeout(() => {
            ordersState.search = input.value.trim();
            ordersState.currentPage = 1;
            ordersState.selectedOrderIds.clear();

            fetchOrders();
        }, 400);
    });
}

/* =========================================================
   BULK SELECTION
   ========================================================= */

function getVisiblePendingOrders() {
    return ordersState.orders.filter(order =>
        order.orderStatus === "pending"
    );
}

function updateBulkSelectionUI() {
    const selectedCount = ordersState.selectedOrderIds.size;

    const countElement = $("#bulkSelectedCount");
    const confirmButton = $("#bulkConfirmBtn");
    const cancelButton = $("#bulkCancelBtn");

    if (countElement) {
        countElement.textContent =
            `${selectedCount} selected`;
    }

    const disabled = selectedCount === 0 || ordersState.bulkProcessing;

    if (confirmButton) {
        confirmButton.disabled = disabled;
    }

    if (cancelButton) {
        cancelButton.disabled = disabled;
    }

    const visiblePending = getVisiblePendingOrders();

    const allVisibleSelected =
        visiblePending.length > 0 &&
        visiblePending.every(order =>
            ordersState.selectedOrderIds.has(getOrderId(order))
        );

    const selectCurrentPageButton = $("#selectCurrentPageOrders");

    if (selectCurrentPageButton) {
        selectCurrentPageButton.textContent = allVisibleSelected
            ? "Deselect current page"
            : "Select current page";
    }

    const selectAllButton = $("#selectAllPendingBtn");

    if (selectAllButton) {
        selectAllButton.disabled =
            visiblePending.length === 0 || ordersState.bulkProcessing;
    }

    [
        "#confirmAllPendingBtn",
        "#cancelAllPendingBtn",
        "#selectCurrentPageOrders"
    ].forEach(selector => {
        const button = $(selector);

        if (button) {
            button.disabled = ordersState.bulkProcessing;
        }
    });

    const headerCheckbox = $("#selectAllPendingCheckbox");

    if (headerCheckbox) {
        headerCheckbox.checked =
            visiblePending.length > 0 && allVisibleSelected;

        headerCheckbox.indeterminate =
            selectedCount > 0 && !allVisibleSelected;
    }
}

function selectVisiblePendingOrders() {
    const pendingOrders = getVisiblePendingOrders();

    if (!pendingOrders.length) {
        showOrdersToast("There are no pending orders on this page.", "error");
        return;
    }

    pendingOrders.forEach(order => {
        ordersState.selectedOrderIds.add(getOrderId(order));
    });

    renderOrdersTable();
    updateBulkSelectionUI();
}

function toggleVisiblePendingOrders() {
    const pendingOrders = getVisiblePendingOrders();

    if (!pendingOrders.length) return;

    const allSelected = pendingOrders.every(order =>
        ordersState.selectedOrderIds.has(getOrderId(order))
    );

    pendingOrders.forEach(order => {
        const id = getOrderId(order);

        if (allSelected) {
            ordersState.selectedOrderIds.delete(id);
        } else {
            ordersState.selectedOrderIds.add(id);
        }
    });

    renderOrdersTable();
    updateBulkSelectionUI();
}

function clearBulkSelection() {
    ordersState.selectedOrderIds.clear();
    renderOrdersTable();
    updateBulkSelectionUI();
}

/* =========================================================
   BULK ORDER FETCHING
   Fetch every pending order, not just the current page.
   ========================================================= */

async function fetchAllPendingOrders() {
    const allOrders = [];

    let page = 1;
    let totalPages = 1;

    do {
        const params = new URLSearchParams({
            page: String(page),
            limit: String(ORDERS_CONFIG.bulkFetchSize),
            status: "pending"
        });

        const data = await ordersApi(
            `/orders?${params.toString()}`
        );

        const batch = data.orders || [];

        allOrders.push(...batch);

        totalPages = Math.max(
            1,
            Number(data.totalPages) || 1
        );

        page++;
    } while (page <= totalPages);

    // Recheck the status in case an order changed while fetching.
    return allOrders.filter(order =>
        order.orderStatus === "pending"
    );
}

/* =========================================================
   UPDATE A SINGLE ORDER
   Uses the existing backend endpoint.
   ========================================================= */

async function updateOneOrderStatus(orderId, newStatus, note = "") {
    return ordersApi(
        `/orders/${encodeURIComponent(orderId)}/status`,
        {
            method: "PATCH",
            body: JSON.stringify({
                orderStatus: newStatus,
                note
            })
        }
    );
}

/* =========================================================
   BULK STATUS UPDATE
   ========================================================= */

async function processBulkOrders(orders, newStatus, source = "selected") {
    if (ordersState.bulkProcessing) return;

    const uniqueOrders = [
        ...new Map(
            orders
                .filter(order =>
                    order.orderStatus === "pending" && getOrderId(order)
                )
                .map(order => [getOrderId(order), order])
        ).values()
    ];

    if (!uniqueOrders.length) {
        showOrdersToast("No pending orders were found.", "error");
        return;
    }

    const actionLabel = newStatus === "processing"
        ? "mark as Ready to Ship"
        : "cancel";

    const warning = newStatus === "cancelled"
        ? "\n\nCancelled orders will have their product stock restored."
        : "";

    const confirmed = window.confirm(
        `Are you sure you want to ${actionLabel} ${uniqueOrders.length} pending order(s)?${warning}`
    );

    if (!confirmed) return;

    ordersState.bulkProcessing = true;
    updateBulkSelectionUI();

    const confirmButton = $("#bulkConfirmBtn");
    const cancelButton = $("#bulkCancelBtn");

    const originalConfirmText = confirmButton?.innerHTML;
    const originalCancelText = cancelButton?.innerHTML;

    if (confirmButton) {
        confirmButton.disabled = true;
        confirmButton.textContent = "Processing...";
    }

    if (cancelButton) {
        cancelButton.disabled = true;
        cancelButton.textContent = "Processing...";
    }

    let successful = 0;
    let failed = 0;
    const failedOrders = [];

    try {
        // Process sequentially. This avoids overwhelming the API
        // and ensures each cancellation uses the existing stock-restoration logic.
        for (const order of uniqueOrders) {
            const orderId = getOrderId(order);

            try {
                await updateOneOrderStatus(
                    orderId,
                    newStatus,
                    `Bulk ${actionLabel} from admin orders page.`
                );

                successful++;

                ordersState.selectedOrderIds.delete(orderId);

            } catch (error) {
                failed++;

                failedOrders.push({
                    orderNumber: order.orderNumber || orderId,
                    message: error.message
                });

                console.error(
                    `Failed to ${actionLabel} order ${orderId}:`,
                    error
                );
            }
        }

        if (failed === 0) {
            showOrdersToast(
                `${successful} order(s) ${newStatus} successfully.`
            );
        } else {
            showOrdersToast(
                `${successful} successful, ${failed} failed. Check the console for details.`,
                "error"
            );

            console.table(failedOrders);
        }

    } finally {
        ordersState.bulkProcessing = false;

        if (confirmButton) {
            confirmButton.innerHTML =
                originalConfirmText || "Confirm selected";
        }

        if (cancelButton) {
            cancelButton.innerHTML =
                originalCancelText || "Cancel selected";
        }

        updateBulkSelectionUI();

        await Promise.all([
            fetchOrders(),
            fetchOrderStats()
        ]);
    }
}

/* =========================================================
   BULK SELECTED ACTIONS
   ========================================================= */

async function confirmSelectedOrders() {
    const selectedIds = [...ordersState.selectedOrderIds];

    const selectedOrders = ordersState.orders.filter(order =>
        selectedIds.includes(getOrderId(order)) &&
        order.orderStatus === "pending"
    );

    await processBulkOrders(
        selectedOrders,
        "processing",
        "selected"
    );
}

async function cancelSelectedOrders() {
    const selectedIds = [...ordersState.selectedOrderIds];

    const selectedOrders = ordersState.orders.filter(order =>
        selectedIds.includes(getOrderId(order)) &&
        order.orderStatus === "pending"
    );

    await processBulkOrders(
        selectedOrders,
        "cancelled",
        "selected"
    );
}

/* =========================================================
   CONFIRM ALL PENDING ORDERS
   ========================================================= */

async function confirmAllPendingOrders() {
    if (ordersState.bulkProcessing) return;

    ordersState.bulkProcessing = true;
    updateBulkSelectionUI();

    try {
        showOrdersToast("Loading all pending orders...");

        const pendingOrders = await fetchAllPendingOrders();

        if (!pendingOrders.length) {
            showOrdersToast("There are no pending orders to confirm.");
            return;
        }

        // The processing function manages its own busy state.
        ordersState.bulkProcessing = false;

        await processBulkOrders(
            pendingOrders,
            "processing",
            "all"
        );

    } catch (error) {
        showOrdersToast(error.message, "error");

    } finally {
        ordersState.bulkProcessing = false;
        updateBulkSelectionUI();
    }
}

/* =========================================================
   CANCEL ALL PENDING ORDERS
   ========================================================= */

async function cancelAllPendingOrders() {
    if (ordersState.bulkProcessing) return;

    ordersState.bulkProcessing = true;
    updateBulkSelectionUI();

    try {
        showOrdersToast("Loading all pending orders...");

        const pendingOrders = await fetchAllPendingOrders();

        if (!pendingOrders.length) {
            showOrdersToast("There are no pending orders to cancel.");
            return;
        }

        // The processing function manages its own busy state.
        ordersState.bulkProcessing = false;

        await processBulkOrders(
            pendingOrders,
            "cancelled",
            "all"
        );

    } catch (error) {
        showOrdersToast(error.message, "error");

    } finally {
        ordersState.bulkProcessing = false;
        updateBulkSelectionUI();
    }
}

/* =========================================================
   ORDER DETAILS
   ========================================================= */

async function openOrderDetails(orderId) {
    const modal = $("#orderDetailsModal");
    const content = $("#orderDetailsContent");
    if (!modal || !content) return;

    modal.classList.remove("d-none");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";

    const numberElement = $("#orderDetailsNumber");
    if (numberElement) numberElement.textContent = "Loading...";
    const saveButton = $("#saveOrderStatusBtn");
    if (saveButton) saveButton.disabled = true;

    content.innerHTML = `<div class="orders-loading"><i class="fa-solid fa-spinner fa-spin"></i> Loading order details...</div>`;

    try {
        const [orderResult, shippingResult] = await Promise.all([
            ordersApi(`/orders/${encodeURIComponent(orderId)}`),
            ordersApi("/shipping").catch(error => ({ settings: {}, shippingError: error }))
        ]);
        ordersState.selectedOrder = orderResult.order;
        ordersState.pendingStatus = orderResult.order.orderStatus;
        ordersState.shippingSettings = shippingResult.settings || {};
        renderOrderDetails(orderResult.order);
        if (shippingResult.shippingError) {
            showOrdersToast("Order loaded, but shipping settings could not be loaded. Check the Shipping Manager.", "error");
        }
    } catch (error) {
        content.innerHTML = `<p class="text-danger">${ordersEscape(error.message)}</p>`;
        showOrdersToast(error.message, "error");
    }
}

function buildShippingPackageRow(packageData = {}) {
    const settings = ordersState.shippingSettings || {};
    const order = ordersState.selectedOrder;
    const allProfiles = (settings.packagingProfiles || []).filter(item => item.enabled !== false);
    const hasLive = (order?.items || []).some(item => item.shippingType === "live_aquatic");
    const hasStandard = (order?.items || []).some(item => ["standard", "fragile", "oversized"].includes(item.shippingType));
    const allowedTypes = [
        ...(hasStandard ? ["standard"] : []),
        ...(hasLive ? ["live_aquatic"] : [])
    ];
    const packageType = allowedTypes.includes(packageData.packageType)
        ? packageData.packageType
        : (hasLive && !hasStandard ? "live_aquatic" : "standard");
    const destinationPin = String(order?.shippingAddress?.postalCode || "").replace(/\D/g, "");

    const serviceOptionsFor = (type, selectedId = "") => {
        const services = (settings.carrierServices || []).filter(service =>
            service.enabled !== false &&
            (type !== "live_aquatic" || service.acceptsLiveAquatic === true) &&
            (type !== "standard" || service.acceptsStandardShipments !== false)
        );
        return [
            `<option value="">Select courier service</option>`,
            ...services.map(service => `<option value="${ordersEscape(service.serviceId)}" ${selectedId === service.serviceId ? "selected" : ""}>${ordersEscape(service.carrierName)} — ${ordersEscape(service.serviceName)}</option>`)
        ].join("");
    };
    const profileOptionsFor = (type, selectedId = "") => {
        const compatible = allProfiles.filter(profile =>
            type === "live_aquatic"
                ? profile.profileType === "live_aquatic"
                : ["standard", "fragile", "oversized"].includes(profile.profileType)
        );
        return [
            `<option value="">Custom package</option>`,
            ...compatible.map(profile => `<option value="${ordersEscape(profile.profileId)}" ${selectedId === profile.profileId ? "selected" : ""}>${ordersEscape(profile.name)} (${ordersEscape(profile.lengthCm)} × ${ordersEscape(profile.widthCm)} × ${ordersEscape(profile.heightCm)} cm)</option>`)
        ].join("");
    };

    const row = document.createElement("div");
    row.className = "shipping-package-editor";
    row.dataset.shippingPackage = "";
    row.innerHTML = `
        <div class="shipping-package-editor-head"><strong>Parcel</strong><button type="button" class="shipping-package-remove" data-remove-shipping-package>Remove</button></div>
        <div class="shipping-package-grid">
            <div><label>Parcel contents</label><select data-package-type>${allowedTypes.map(type => `<option value="${type}" ${packageType === type ? "selected" : ""}>${type === "live_aquatic" ? "Live aquatic stock" : "Standard / equipment"}</option>`).join("")}</select></div>
            <div><label>Packaging profile</label><select data-package-profile>${profileOptionsFor(packageType, packageData.profileId || "")}</select></div>
            <div><label>Courier service</label><select data-package-service>${serviceOptionsFor(packageType, packageData.carrierServiceId || "")}</select></div>
            <div><label>Destination rate zone</label><select data-package-zone><option value="">Select destination zone</option></select></div>
            <div><label>Final gross weight (kg)</label><input data-package-weight type="number" min="0.001" step="0.001" required value="${packageData.actualWeightKg ?? ""}" placeholder="e.g. 4.250"></div>
            <div><label>External length (cm)</label><input data-package-length type="number" min="0.1" step="0.1" required value="${packageData.lengthCm ?? ""}"></div>
            <div><label>External width (cm)</label><input data-package-width type="number" min="0.1" step="0.1" required value="${packageData.widthCm ?? ""}"></div>
            <div><label>External height (cm)</label><input data-package-height type="number" min="0.1" step="0.1" required value="${packageData.heightCm ?? ""}"></div>
        </div>
        <small class="shipping-package-help">Weigh the complete ready-to-ship parcel. Measure the outermost carton, including any outer cardboard around a thermocol box.</small>
    `;

    const typeSelect = row.querySelector("[data-package-type]");
    const profileSelect = row.querySelector("[data-package-profile]");
    const serviceSelect = row.querySelector("[data-package-service]");
    const zoneSelect = row.querySelector("[data-package-zone]");

    const findMappedZone = service => {
        const rates = service?.zoneRates || [];
        const hasMappings = rates.some(rate => (rate.postalCodes || []).length || (rate.postalCodePrefixes || []).length);
        if (!hasMappings || !destinationPin) return null;
        const exact = rates.find(rate => (rate.postalCodes || []).includes(destinationPin));
        if (exact) return exact;
        const prefixMatches = rates.flatMap(rate =>
            (rate.postalCodePrefixes || [])
                .filter(prefix => destinationPin.startsWith(prefix))
                .map(prefix => ({ rate, prefix }))
        ).sort((a, b) => b.prefix.length - a.prefix.length);
        return prefixMatches[0]?.rate || null;
    };

    const populateZones = selectedZone => {
        const service = (settings.carrierServices || []).find(item => item.serviceId === serviceSelect.value);
        const rates = service?.zoneRates || [];
        const hasMappings = rates.some(rate => (rate.postalCodes || []).length || (rate.postalCodePrefixes || []).length);
        const mapped = findMappedZone(service);
        const preferredZone = mapped?.zoneCode || selectedZone || "";
        const choices = rates.filter(rate => !hasMappings || !mapped || rate.zoneCode === mapped.zoneCode);
        zoneSelect.innerHTML = [
            `<option value="">Select destination rate zone</option>`,
            ...choices.map(rate => `<option value="${ordersEscape(rate.zoneCode)}" ${preferredZone === rate.zoneCode ? "selected" : ""}>${ordersEscape(rate.zoneCode)} — ${ordersEscape(rate.zoneName)}</option>`)
        ].join("");
        if (hasMappings && !mapped) {
            zoneSelect.innerHTML = `<option value="">No zone configured for PIN ${ordersEscape(destinationPin || "—")}</option>`;
        }
    };

    const setProfileDimensions = profile => {
        if (!profile) return;
        row.querySelector("[data-package-length]").value = profile.lengthCm;
        row.querySelector("[data-package-width]").value = profile.widthCm;
        row.querySelector("[data-package-height]").value = profile.heightCm;
    };

    serviceSelect.addEventListener("change", () => populateZones(""));
    typeSelect.addEventListener("change", () => {
        profileSelect.innerHTML = profileOptionsFor(typeSelect.value);
        serviceSelect.innerHTML = serviceOptionsFor(typeSelect.value);
        populateZones("");
    });
    profileSelect.addEventListener("change", () => {
        const profile = allProfiles.find(item => item.profileId === profileSelect.value);
        setProfileDimensions(profile);
    });
    populateZones(packageData.zoneCode || "");
    const selectedProfile = allProfiles.find(item => item.profileId === profileSelect.value);
    if (selectedProfile) {
        const dimensionFields = [
            ["lengthCm", "[data-package-length]"],
            ["widthCm", "[data-package-width]"],
            ["heightCm", "[data-package-height]"]
        ];
        dimensionFields.forEach(([field, selector]) => {
            if (packageData[field] === undefined || packageData[field] === null || packageData[field] === "") {
                row.querySelector(selector).value = selectedProfile[field];
            }
        });
    }
    return row;
}

function renderShippingPackagesEditor(order) {
    const settings = ordersState.shippingSettings || {};
    const hasLive = (order.items || []).some(item => item.shippingType === "live_aquatic");
    const hasStandard = (order.items || []).some(item => ["standard", "fragile", "oversized"].includes(item.shippingType));
    const hasManual = (order.items || []).some(item => item.shippingType === "manual_quote");
    const onlyServices = (order.items || []).every(item => item.shippingType === "service");
    const hasPackageItems = hasLive || hasStandard;
    const shippingLocked = ["confirmed", "dispatched"].includes(order.shippingStatus) ||
        ["shipped", "delivered", "cancelled"].includes(order.orderStatus);
    const packages = Array.isArray(order.shippingPackages) ? order.shippingPackages : [];
    const fee = Number(order.shippingFee || 0);
    const breakdown = order.shippingBreakdown || {};
    const hasSavedQuote = order.shippingStatus === "quoted" || order.shippingStatus === "confirmed" || order.shippingStatus === "dispatched";
    const shippingPaidAtCheckout = Boolean(order.shippingDeliveryMethod && order.paymentStatus === "paid");
    const configuredRates = settings.transportRates || {};
    const hasLiveShippingRate = !["local", "train", "air"].every(method => configuredRates[method]?.enabled === false);
    const hasSurfaceShippingRate = configuredRates.surface?.enabled === true || (settings.carrierServices || []).length > 0;
    const missingShippingRates = (hasLive && !hasLiveShippingRate) || (hasStandard && !hasSurfaceShippingRate);

    const packageSummary = packages.map((item, index) => `
        <div class="shipping-quote-parcel">
            <strong>Parcel ${index + 1}: ${ordersEscape(item.profileName || "Custom package")} · ${ordersEscape(item.deliveryLabel || item.serviceName || item.deliveryMethod || "Delivery")} (${ordersEscape(item.packageType || "standard")})</strong>
            <span>${ordersEscape(item.lengthCm)} × ${ordersEscape(item.widthCm)} × ${ordersEscape(item.heightCm)} cm · ${ordersEscape(item.actualWeightKg)} kg actual · ${ordersEscape(item.volumetricWeightKg)} kg volumetric · ${ordersEscape(item.billableWeightKg)} kg billed</span>
            <span>Carrier: ${ordersEscape(item.carrierName || "Book carrier after packing")} · Service: ${ordersEscape(item.serviceName || item.deliveryMethod || "—")} · ${ordersMoney(item.courierCharge)} base freight</span>
            <span>Packaging ${ordersMoney(item.packagingMaterialCost)} · Terminal ${ordersMoney(item.terminalHandlingFee)} · Last mile ${ordersMoney(item.lastMileD2dFee)} · Fuel ${ordersMoney(item.fuelSurcharge)} · Parcel total ${ordersMoney(item.shippingFee)}</span>
        </div>
    `).join("");

    const editor = document.createElement("div");
    editor.innerHTML = `
        <section class="order-detail-section order-shipping-section">
            <div class="order-shipping-heading">
                <div>
                    <h3 class="order-detail-heading">Shipping &amp; packing</h3>
                    <p class="order-shipping-note">${hasLive ? "Live aquatic items: weigh the complete water-filled bags and finished thermocol parcel. Use the external dimensions of the outermost carton." : "Use the final packed gross weight and external dimensions. An order can be split into multiple parcels."}</p>
                </div>
                <span class="order-shipping-status">${ordersEscape(ordersStatusLabel(order.shippingStatus || "pending"))}</span>
            </div>
            ${onlyServices ? `<p>This order contains services only and does not require parcel shipping.</p>` : ""}
            ${hasManual ? `
                <div class="shipping-manual-quote">
                    <strong>Manual shipping quotation</strong>
                    <p>Use this for oversized aquariums, custom-built items or deliveries priced outside the configured courier rate cards.</p>
                    <div class="shipping-manual-quote-fields">
                        <div><label for="manualShippingQuoteAmount">Manual shipping amount (₹)</label><input id="manualShippingQuoteAmount" type="number" min="0" step="0.01" ${hasSavedQuote ? `value="${breakdown.manualQuoteAmount ?? ""}"` : ""} placeholder="Enter quoted amount" ${shippingLocked ? "disabled" : ""}></div>
                        <div><label for="manualShippingQuoteNote">Quotation note</label><input id="manualShippingQuoteNote" maxlength="300" value="${ordersEscape(breakdown.manualQuoteNote || "")}" placeholder="e.g. Dedicated vehicle and protective crating" ${order.shippingStatus === "confirmed" || order.shippingStatus === "dispatched" ? "disabled" : ""}></div>
                    </div>
                </div>
            ` : ""}
            ${hasPackageItems && !shippingLocked ? `
                <div class="shipping-package-editor-list" id="shippingPackageEditorList"></div>
                <button type="button" class="shipping-package-add" id="addShippingPackage">＋ Add another parcel</button>
            ` : ""}
            ${!onlyServices && !shippingLocked ? `
                <div class="shipping-package-actions">
                    <button type="button" class="shipping-package-calculate" id="calculateShippingQuote">Calculate and save quote</button>
                </div>
                <small class="order-shipping-note">Courier charges are calculated by the backend from the selected service's divisor, minimum weight, rounding rule and destination rate. Live-stock handling is added once per order. Customer approval is recorded separately.</small>
            ` : ""}
            ${shippingLocked && order.shippingStatus === "confirmed" ? `<p class="shipping-customer-confirmed">Quote locked after customer approval. The order may now proceed to dispatch.</p>` : ""}
            ${shippingLocked && order.shippingStatus === "dispatched" ? `<p class="shipping-customer-confirmed">Shipment is dispatched. Shipping details are locked.</p>` : ""}
            ${hasSavedQuote ? `
                <div class="shipping-quote-result">
                    <h4>Saved shipping quote</h4>
                    ${packageSummary || ""}
                    <div class="shipping-quote-totals">
                        <div><span>Base freight / courier</span><strong>${ordersMoney(breakdown.courierCost)}</strong></div>
                        <div><span>Packaging materials &amp; weather pack</span><strong>${ordersMoney(breakdown.packagingMaterialCost)}</strong></div>
                        <div><span>Terminal / station handling</span><strong>${ordersMoney(breakdown.terminalHandlingFee)}</strong></div>
                        <div><span>Last-mile D2D</span><strong>${ordersMoney(breakdown.lastMileD2dFee)}</strong></div>
                        <div><span>Remote PIN surcharge</span><strong>${ordersMoney(breakdown.remotePincodeSurcharge)}</strong></div>
                        <div><span>Fuel surcharge</span><strong>${ordersMoney(breakdown.fuelSurcharge)}</strong></div>
                        <div><span>Legacy live special handling</span><strong>${ordersMoney(breakdown.specialHandlingFee)}</strong></div>
                        ${hasManual ? `<div><span>Manual shipping quote</span><strong>${ordersMoney(breakdown.manualQuoteAmount)}</strong></div><p>${ordersEscape(breakdown.manualQuoteNote || "")}</p>` : ""}
                        <div class="total"><span>Shipping fee charged at checkout</span><strong>${ordersMoney(fee)}</strong></div>
                    </div>
                    ${shippingPaidAtCheckout
                        ? `<p class="order-shipping-note">This delivery method and shipping charge were confirmed and paid during checkout. MIZUMI absorbs normal differences between this estimate and the final packed shipment cost.</p>`
                        : `<p class="order-shipping-note">This quote is saved with the order. Confirm the final amount with the customer before dispatch if it was not prepaid at checkout.</p>`}
                    ${order.shippingStatus === "quoted" && !shippingLocked && !shippingPaidAtCheckout ? `<button type="button" class="shipping-confirm-customer" id="confirmShippingWithCustomer">Record customer approval</button><small class="order-shipping-note">Only use this after the customer has explicitly agreed to the quoted total.</small>` : ""}
                    ${order.shippingStatus === "confirmed" ? `<p class="shipping-customer-confirmed">${shippingPaidAtCheckout ? "Shipping was paid at checkout. Prepare the shipment and add tracking details after carrier booking." : "Customer approval recorded. You may now mark the order as shipped."}</p>` : ""}
                    ${order.shippingStatus === "dispatched" ? `<p class="shipping-customer-confirmed">Shipment marked as dispatched.</p>` : ""}
                </div>
            ` : ""}
            ${hasPackageItems && missingShippingRates ? `<p class="order-shipping-warning">One or more shipment types have no enabled rate configuration. Review the Train / Air / Surface rate cards in Add Product before dispatch.</p>` : ""}
        </section>
    `;
    return editor.firstElementChild.outerHTML;
}

async function confirmShippingWithCustomer() {
    const order = ordersState.selectedOrder;
    if (!order) return;
    const button = $("#confirmShippingWithCustomer");
    if (!window.confirm("Have you received the customer's explicit approval for the quoted shipping amount?")) return;
    if (button) { button.disabled = true; button.textContent = "Recording approval…"; }
    try {
        const result = await ordersApi(`/orders/${encodeURIComponent(getOrderId(order))}/shipping/confirm`, { method: "PATCH", body: JSON.stringify({}) });
        ordersState.selectedOrder = result.order;
        renderOrderDetails(result.order);
        showOrdersToast(result.message || "Customer shipping approval recorded.");
    } catch (error) {
        showOrdersToast(error.message || "Unable to record approval.", "error");
        if (button) { button.disabled = false; button.textContent = "Record customer approval"; }
    }
}

async function saveOrderShippingQuote() {
    const order = ordersState.selectedOrder;
    const list = $("#shippingPackageEditorList");
    if (!order) return;

    const rows = list ? Array.from(list.querySelectorAll("[data-shipping-package]")) : [];
    const packages = rows.map(row => ({
        profileId: row.querySelector("[data-package-profile]").value,
        packageType: row.querySelector("[data-package-type]").value,
        carrierServiceId: row.querySelector("[data-package-service]").value,
        zoneCode: row.querySelector("[data-package-zone]").value,
        actualWeightKg: row.querySelector("[data-package-weight]").value,
        lengthCm: row.querySelector("[data-package-length]").value,
        widthCm: row.querySelector("[data-package-width]").value,
        heightCm: row.querySelector("[data-package-height]").value
    }));

    const manualAmountInput = $("#manualShippingQuoteAmount");
    const manualNoteInput = $("#manualShippingQuoteNote");
    const manualQuote = manualAmountInput ? {
        amount: manualAmountInput.value,
        note: manualNoteInput?.value.trim() || ""
    } : undefined;

    if (!packages.length && (!manualQuote || manualQuote.amount === "")) {
        showOrdersToast("Add a parcel or enter a manual shipping quotation.", "error");
        return;
    }

    const button = $("#calculateShippingQuote");
    if (button) { button.disabled = true; button.textContent = "Calculating…"; }
    try {
        const result = await ordersApi(`/orders/${encodeURIComponent(getOrderId(order))}/shipping`, {
            method: "PATCH",
            body: JSON.stringify({ packages, manualQuote })
        });
        ordersState.selectedOrder = result.order;
        renderOrderDetails(result.order);
        await fetchOrders();
        showOrdersToast(result.message || "Shipping quote saved.");
    } catch (error) {
        showOrdersToast(error.message || "Unable to calculate shipping.", "error");
        if (button) { button.disabled = false; button.textContent = "Calculate and save quote"; }
    }
}

/* =========================================================
   RENDER ORDER DETAILS
   ========================================================= */

function renderOrderDetails(order) {
    const content = $("#orderDetailsContent");

    if (!content) return;

    const numberElement = $("#orderDetailsNumber");

    if (numberElement) {
        numberElement.textContent =
            order.orderNumber || "Order details";
    }

    const customer = order.customer || {};
    const address = order.shippingAddress || {};
    const items = Array.isArray(order.items) ? order.items : [];
    const isShippingPending = !order.shippingStatus || order.shippingStatus === "pending";

    const currentStatus = order.orderStatus;
    const needsParcelShipping = items.some(item => item.shippingType !== "service");
    const shippingApproved = order.shippingStatus === "confirmed" || order.shippingStatus === "dispatched";
    const allowedStatuses = (ORDER_TRANSITIONS[currentStatus] || []).filter(status =>
        status !== "shipped" || !needsParcelShipping || shippingApproved
    );
    const canUpdate = allowedStatuses.length > 0;

    const itemHTML = items.map(item => `
        <div class="order-detail-product">
            <div class="order-detail-product-info">
                <strong>
                    ${ordersEscape(item.name || "Product")}
                </strong>

                <small>
                    SKU: ${ordersEscape(item.sku || "—")}
                    · ${Number(item.quantity) || 0} ×
                    ${ordersEscape(ordersMoney(item.price))}
                </small>
            </div>

            <span class="order-detail-product-price">
                ${ordersEscape(ordersMoney(item.subtotal))}
            </span>
        </div>
    `).join("");

    const history = Array.isArray(order.statusHistory)
        ? [...order.statusHistory].reverse()
        : [];

    const historyHTML = history.map(entry => `
        <div class="order-history-item">
            <strong>
                ${ordersEscape(ordersStatusLabel(entry.status))}
            </strong>

            <small>
                ${ordersEscape(ordersDateTime(entry.changedAt))}
            </small>

            <p>
                ${ordersEscape(entry.note || "")}
            </p>
        </div>
    `).join("");

    const statusOptions = canUpdate
        ? allowedStatuses.map(status => `
            <option value="${status}">
                ${ordersEscape(ordersStatusLabel(status))}
            </option>
        `).join("")
        : `
            <option value="${ordersEscape(currentStatus)}">
                ${ordersEscape(ordersStatusLabel(currentStatus))}
            </option>
        `;

    content.innerHTML = `
        <section class="order-detail-section">
            <h3 class="order-detail-heading">
                Customer Information
            </h3>

            <div class="order-detail-grid">
                <div class="order-detail-field">
                    <small>Customer Name</small>
                    <strong>${ordersEscape(customer.name || "—")}</strong>
                </div>

                <div class="order-detail-field">
                    <small>Phone Number</small>
                    <strong>${ordersEscape(customer.phone || "—")}</strong>
                </div>

                <div class="order-detail-field">
                    <small>Email Address</small>
                    <strong>${ordersEscape(customer.email || "Not provided")}</strong>
                </div>

                <div class="order-detail-field">
                    <small>Order Date</small>
                    <strong>${ordersEscape(ordersDateTime(order.createdAt))}</strong>
                </div>
            </div>
        </section>

        <section class="order-detail-section">
            <h3 class="order-detail-heading">
                Shipping Address
            </h3>

            <div class="order-detail-field">
                <strong>
                    ${ordersEscape(address.addressLine1 || "")}
                    ${address.addressLine2
                        ? ", " + ordersEscape(address.addressLine2)
                        : ""}
                </strong>

                <strong>
                    ${ordersEscape(address.city || "")},
                    ${ordersEscape(address.state || "")}
                    ${ordersEscape(address.postalCode || "")}
                </strong>

                <strong>
                    ${ordersEscape(address.country || "India")}
                </strong>
            </div>
        </section>

        <section class="order-detail-section">
            <h3 class="order-detail-heading">
                Ordered Products
            </h3>

            <div class="order-detail-products">
                ${itemHTML || "<p>No products found.</p>"}
            </div>
        </section>

        ${renderShippingPackagesEditor(order)}

        <section class="order-detail-section shipping-label-section">
            <h3 class="order-detail-heading">Shipping Label</h3>
            ${order.shippingLabel?.trackingNumber ? `
                <div class="shipping-label-saved">
                    <strong>${ordersEscape(order.shippingLabel.carrierName)}</strong>
                    <span>AWB / Tracking: ${ordersEscape(order.shippingLabel.trackingNumber)}</span>
                    <small>Label details saved ${ordersEscape(ordersDateTime(order.shippingLabel.generatedAt))}</small>
                    <button type="button" class="shipping-label-print" data-print-shipping-label>Print label</button>
                </div>
            ` : order.paymentStatus === "paid" && order.orderStatus !== "cancelled" && needsParcelShipping ? `
                <p class="order-shipping-note">Enter the courier and tracking number after booking the shipment. This creates a printable MIZUMI dispatch label; it does not book a pickup or mark the order as shipped.</p>
                <div class="shipping-label-fields">
                    <div><label for="shippingLabelCarrier">Courier company</label><input id="shippingLabelCarrier" maxlength="80" placeholder="e.g. India Post / Delhivery" required></div>
                    <div><label for="shippingLabelTracking">AWB / Tracking number</label><input id="shippingLabelTracking" maxlength="80" placeholder="Enter the courier tracking number" required></div>
                </div>
                <button type="button" class="shipping-label-print" id="saveAndPrintShippingLabel">Save details &amp; print label</button>
            ` : `
                <p class="order-shipping-note">${order.paymentStatus !== "paid" ? "Shipping labels are available only for paid orders." : order.orderStatus === "cancelled" ? "Cancelled orders cannot receive shipping labels." : "This order does not contain physical items."}</p>
            `}
        </section>

        <section class="order-detail-section">
            <h3 class="order-detail-heading">
                Order Summary
            </h3>

            <div class="order-detail-totals">
                <div class="order-detail-total-row">
                    <span>Subtotal</span>
                    <strong>${ordersEscape(ordersMoney(order.subtotal))}</strong>
                </div>

                <div class="order-detail-total-row">
                    <span>Shipping</span>
                    <strong>${isShippingPending ? "To be confirmed after packing" : ordersEscape(ordersMoney(order.shippingFee))}</strong>
                </div>

                <div class="order-detail-total-row">
                    <span>Discount</span>
                    <strong>${ordersEscape(ordersMoney(order.discount))}</strong>
                </div>

                <div class="order-detail-total-row grand-total">
                    <span>${isShippingPending ? "Subtotal before shipping" : "Total"}</span>
                    <strong>${ordersEscape(ordersMoney(order.total))}</strong>
                </div>
            </div>
        </section>

        <section class="order-detail-section">
            <h3 class="order-detail-heading">
                Payment Information
            </h3>

            <div class="order-detail-grid">
                <div class="order-detail-field">
                    <small>Payment Method</small>
                    <strong>
                        ${ordersEscape(ordersStatusLabel(order.paymentMethod))}
                    </strong>
                </div>

                <div class="order-detail-field">
                    <small>Payment Status</small>
                    <strong>
                        ${ordersEscape(ordersStatusLabel(order.paymentStatus))}
                    </strong>
                </div>
            </div>
        </section>

        ${order.autoCancelledAt || (order.refundStatus && order.refundStatus !== "not_required") ? `
            <section class="order-detail-section">
                <h3 class="order-detail-heading">Automatic Cancellation & Refund</h3>
                <div class="order-detail-grid">
                    <div class="order-detail-field">
                        <small>Cancellation</small>
                        <strong>${ordersEscape(order.autoCancelledAt ? ordersDateTime(order.autoCancelledAt) : "Manual cancellation")}</strong>
                    </div>
                    <div class="order-detail-field">
                        <small>Refund Status</small>
                        <strong>${ordersEscape(ordersStatusLabel(order.refundStatus || "not_required"))}</strong>
                    </div>
                    <div class="order-detail-field">
                        <small>Refund Amount</small>
                        <strong>${ordersEscape(ordersMoney(order.refundAmount || 0))}</strong>
                    </div>
                    <div class="order-detail-field">
                        <small>Customer Email</small>
                        <strong>${ordersEscape(ordersStatusLabel(order.cancellationEmailStatus || "not_required"))}</strong>
                    </div>
                </div>
                ${order.autoCancellationReason ? `<p>${ordersEscape(order.autoCancellationReason)}</p>` : ""}
                ${order.refundStatus === "queued" ? `<small>Refund is queued. Gateway processing is not connected yet.</small>` : ""}
            </section>
        ` : ""}

        ${order.customerNote ? `
            <section class="order-detail-section">
                <h3 class="order-detail-heading">
                    Customer Note
                </h3>

                <div class="order-detail-field">
                    <strong>${ordersEscape(order.customerNote)}</strong>
                </div>
            </section>
        ` : ""}

        <section class="order-detail-section">
            <h3 class="order-detail-heading">
                Update Order Status
            </h3>

            <div class="order-detail-field">
                <div class="order-status-control">
                    <label for="orderStatusSelect">
                        Order Status
                    </label>

                    <select
                        id="orderStatusSelect"
                        ${canUpdate ? "" : "disabled"}
                    >
                        ${statusOptions}
                    </select>

                    <label for="orderStatusNote">
                        Internal Status Note
                    </label>

                    <textarea
                        id="orderStatusNote"
                        maxlength="500"
                        placeholder="Add an optional note about this status update..."
                        ${canUpdate ? "" : "disabled"}
                    ></textarea>

                    ${!canUpdate ? `
                        <small>
                            This order has reached a final status.
                        </small>
                    ` : ""}
                </div>
            </div>
        </section>

        <section class="order-detail-section">
            <h3 class="order-detail-heading">
                Order Timeline
            </h3>

            <div class="order-status-history">
                ${historyHTML || "<p>No status history available.</p>"}
            </div>
        </section>
    `;

    const packageList = $("#shippingPackageEditorList");
    if (packageList) {
        const defaultProduct = (order.items || []).length === 1 &&
            ["standard", "fragile", "oversized", "live_aquatic"].includes(order.items[0].shippingType)
            ? order.items[0]
            : null;
        const hasStoredPackageMeasurements = defaultProduct && [
            defaultProduct.packageWeightKg,
            defaultProduct.packageLengthCm,
            defaultProduct.packageWidthCm,
            defaultProduct.packageHeightCm
        ].every(value => Number(value) > 0);
        const hasReusablePackagingProfile = Boolean(defaultProduct?.packagingProfileId);
        const defaultPackage = defaultProduct && (hasStoredPackageMeasurements || hasReusablePackagingProfile)
            ? {
                profileId: defaultProduct.packagingProfileId || "",
                actualWeightKg: defaultProduct.packageWeightKg ?? "",
                lengthCm: defaultProduct.packageLengthCm ?? "",
                widthCm: defaultProduct.packageWidthCm ?? "",
                heightCm: defaultProduct.packageHeightCm ?? "",
                packageType: defaultProduct.shippingType === "live_aquatic" ? "live_aquatic" : "standard"
            }
            : {};
        const existingPackages = Array.isArray(order.shippingPackages) && order.shippingPackages.length
            ? order.shippingPackages
            : [defaultPackage];
        existingPackages.forEach(item => packageList.appendChild(buildShippingPackageRow(item)));
        $("#addShippingPackage")?.addEventListener("click", () => packageList.appendChild(buildShippingPackageRow()));
        packageList.addEventListener("click", event => {
            if (event.target.closest("[data-remove-shipping-package]")) {
                const row = event.target.closest("[data-shipping-package]");
                if (packageList.children.length > 1) row.remove();
                else showOrdersToast("An order quote must contain at least one parcel.", "error");
            }
        });
    }
    $("#calculateShippingQuote")?.addEventListener("click", saveOrderShippingQuote);

    $("#confirmShippingWithCustomer")?.addEventListener("click", confirmShippingWithCustomer);

    const saveButton = $("#saveOrderStatusBtn");

    if (saveButton) {
        saveButton.disabled = !canUpdate;
    }

    if (canUpdate) {
        $("#orderStatusSelect")?.addEventListener("change", event => {
            ordersState.pendingStatus = event.target.value;

            if (saveButton) {
                saveButton.disabled =
                    ordersState.pendingStatus === order.orderStatus;
            }
        });
    }
}

/* =========================================================
   UPDATE ORDER STATUS — SINGLE ORDER
   ========================================================= */

async function openShippingLabelWindow() {
    const popup = window.open("", "_blank", "width=760,height=900");
    if (!popup) {
        showOrdersToast("Allow pop-ups to print the shipping label.", "error");
        return null;
    }
    return popup;
}

function writeShippingLabel(popup, order) {
    if (!popup || !order) return;
    const customer = order.customer || {};
    const address = order.shippingAddress || {};
    const label = order.shippingLabel || {};
    const itemLines = (order.items || [])
        .filter(item => item.shippingType !== "service")
        .map(item => `<li>${ordersEscape(item.name || "Product")} × ${Number(item.quantity) || 0}</li>`)
        .join("");
    const fullAddress = [
        address.addressLine1,
        address.addressLine2,
        address.city,
        address.state,
        address.postalCode,
        address.country || "India"
    ].filter(Boolean).map(ordersEscape).join(", ");

    popup.document.open();
    popup.document.write(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Shipping label ${ordersEscape(order.orderNumber || "")}</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:18px;font:14px Arial,sans-serif;color:#17231d}
.label{width:4in;min-height:6in;margin:0 auto;border:2px solid #17231d;padding:16px}
.brand{font-size:23px;font-weight:800;letter-spacing:2px;color:#173d35}.sub{font-size:10px;letter-spacing:2px;margin:2px 0 14px}
.top{display:flex;justify-content:space-between;gap:10px;border-bottom:2px solid #17231d;padding-bottom:10px}
.paid{font-weight:800;border:1px solid #173d35;padding:5px 8px;color:#173d35;height:max-content}
.section{padding:12px 0;border-bottom:1px solid #aab3ad}.eyebrow{font-size:10px;font-weight:800;letter-spacing:1px;color:#526158;margin-bottom:7px}
.name{font-size:19px;font-weight:800;margin-bottom:6px}.address{font-size:14px;line-height:1.5}.phone{font-size:16px;font-weight:800;margin-top:7px}
.awb{font-size:20px;font-weight:800;letter-spacing:1px;overflow-wrap:anywhere}.items{padding-left:18px;line-height:1.5;margin:6px 0}
.footer{font-size:10px;color:#526158;padding-top:12px;line-height:1.5}
@media print{@page{size:4in 6in;margin:0}body{padding:0}.label{width:4in;min-height:6in;border:0;margin:0}}
</style></head><body>
<div class="label">
<div class="top"><div><div class="brand">MIZUMI</div><div class="sub">AQUATICS · RANAGHAT, WEST BENGAL</div></div><div class="paid">PREPAID</div></div>
<div class="section"><div class="eyebrow">SHIP TO</div><div class="name">${ordersEscape(customer.name || "Customer")}</div><div class="address">${fullAddress}</div><div class="phone">Phone: ${ordersEscape(customer.phone || "—")}</div></div>
<div class="section"><div class="eyebrow">COURIER</div><div class="name">${ordersEscape(label.carrierName || "—")}</div><div class="eyebrow">AWB / TRACKING NUMBER</div><div class="awb">${ordersEscape(label.trackingNumber || "—")}</div></div>
<div class="section"><div class="eyebrow">ORDER</div><div class="name">${ordersEscape(order.orderNumber || "—")}</div><ul class="items">${itemLines}</ul></div>
<div class="footer">Sender: MIZUMI Aquatics, Ranaghat, Nadia, West Bengal, India<br>Manual store dispatch label — not a courier-issued shipping label.</div>
</div><script>window.onload=()=>window.print();</script></body></html>`);
    popup.document.close();
}

async function saveAndPrintShippingLabel() {
    const order = ordersState.selectedOrder;
    if (!order) return;
    const carrierName = $("#shippingLabelCarrier")?.value.trim() || "";
    const trackingNumber = $("#shippingLabelTracking")?.value.trim() || "";
    if (!carrierName || !trackingNumber) {
        showOrdersToast("Enter both courier company and AWB / tracking number.", "error");
        return;
    }
    const popup = openShippingLabelWindow();
    if (!popup) return;
    const button = $("#saveAndPrintShippingLabel");
    if (button) { button.disabled = true; button.textContent = "Saving label details…"; }
    try {
        const result = await ordersApi(`/orders/${encodeURIComponent(getOrderId(order))}/shipping-label`, {
            method: "PATCH",
            body: JSON.stringify({ carrierName, trackingNumber })
        });
        ordersState.selectedOrder = result.order;
        renderOrderDetails(result.order);
        writeShippingLabel(popup, result.order);
        showOrdersToast(result.message || "Shipping label saved.");
    } catch (error) {
        popup.close();
        showOrdersToast(error.message || "Unable to save shipping label.", "error");
        if (button) { button.disabled = false; button.textContent = "Save details & print label"; }
    }
}

function printSavedShippingLabel() {
    const order = ordersState.selectedOrder;
    if (!order?.shippingLabel?.trackingNumber) return;
    const popup = openShippingLabelWindow();
    if (popup) writeShippingLabel(popup, order);
}

async function saveOrderStatus() {
    const order = ordersState.selectedOrder;

    if (!order) return;

    const newStatus = $("#orderStatusSelect")?.value;
    const note = $("#orderStatusNote")?.value.trim() || "";

    if (!newStatus || newStatus === order.orderStatus) {
        return;
    }

    const allowedStatuses =
        ORDER_TRANSITIONS[order.orderStatus] || [];

    if (!allowedStatuses.includes(newStatus)) {
        showOrdersToast("This status change is not allowed.", "error");
        return;
    }

    if (newStatus === "cancelled") {
        const confirmed = window.confirm(
            "Are you sure you want to cancel this order? Its product stock will be restored."
        );

        if (!confirmed) return;
    }

    const saveButton = $("#saveOrderStatusBtn");

    if (saveButton) {
        saveButton.disabled = true;
        saveButton.textContent = "Saving...";
    }

    try {
        const data = await updateOneOrderStatus(
            getOrderId(order),
            newStatus,
            note
        );

        ordersState.selectedOrder = data.order;

        closeOrderDetails();

        showOrdersToast(
            data.message || "Order status updated successfully."
        );

        await Promise.all([
            fetchOrders(),
            fetchOrderStats()
        ]);

    } catch (error) {
        showOrdersToast(error.message, "error");

        if (saveButton) {
            saveButton.disabled = false;
            saveButton.textContent = "Save Status";
        }
    }
}

/* =========================================================
   CLOSE ORDER DETAILS
   ========================================================= */

function closeOrderDetails() {
    const modal = $("#orderDetailsModal");

    if (!modal) return;

    modal.classList.add("d-none");
    modal.setAttribute("aria-hidden", "true");

    document.body.style.overflow = "";

    ordersState.selectedOrder = null;
    ordersState.pendingStatus = null;
    ordersState.shippingSettings = null;

    const saveButton = $("#saveOrderStatusBtn");

    if (saveButton) {
        saveButton.disabled = true;
    }
}

/* =========================================================
   REFRESH ALL DATA
   ========================================================= */

async function refreshOrdersPage() {
    await Promise.all([
        fetchOrders(),
        fetchOrderStats()
    ]);
}

/* =========================================================
   BULK ACTION EVENT LISTENERS
   ========================================================= */

function setupBulkOrderEvents() {
    // Individual row checkbox selection.
    $("#ordersTableBody")?.addEventListener("change", event => {
        const checkbox = event.target.closest("[data-order-select]");

        if (!checkbox) return;

        const orderId = checkbox.dataset.orderSelect;

        if (!orderId) return;

        if (checkbox.checked) {
            ordersState.selectedOrderIds.add(orderId);
        } else {
            ordersState.selectedOrderIds.delete(orderId);
        }

        updateBulkSelectionUI();
    });

    // Select all pending orders on the current page.
    $("#selectAllPendingBtn")?.addEventListener("click", () => {
        selectVisiblePendingOrders();
    });

    // Optional current-page toggle button.
    $("#selectCurrentPageOrders")?.addEventListener("click", () => {
        toggleVisiblePendingOrders();
    });

    // Optional table header checkbox.
    $("#selectAllPendingCheckbox")?.addEventListener("change", event => {
        if (event.target.checked) {
            selectVisiblePendingOrders();
        } else {
            getVisiblePendingOrders().forEach(order => {
                ordersState.selectedOrderIds.delete(getOrderId(order));
            });

            renderOrdersTable();
            updateBulkSelectionUI();
        }
    });

    // Confirm selected orders.
    $("#bulkConfirmBtn")?.addEventListener("click", () => {
        confirmSelectedOrders();
    });

    // Cancel selected orders.
    $("#bulkCancelBtn")?.addEventListener("click", () => {
        cancelSelectedOrders();
    });

    // Confirm every pending order across all pages.
    $("#confirmAllPendingBtn")?.addEventListener("click", () => {
        confirmAllPendingOrders();
    });

    // Cancel every pending order across all pages.
    $("#cancelAllPendingBtn")?.addEventListener("click", () => {
        cancelAllPendingOrders();
    });
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

function setupOrdersEvents() {
    // Status tabs.
    $("#orderStatusTabs")?.addEventListener("click", event => {
        const tab = event.target.closest("[data-status]");

        if (!tab) return;

        setOrdersStatus(tab.dataset.status);
    });

    // Search.
    setupOrdersSearch();

    // Date filter.
    $("#orderDateFilter")?.addEventListener("change", event => {
        ordersState.dateFilter = event.target.value;
        ordersState.currentPage = 1;
        ordersState.selectedOrderIds.clear();

        fetchOrders();
    });

    // Pagination.
    $("#ordersPrevPage")?.addEventListener("click", () => {
        if (ordersState.currentPage <= 1) return;

        ordersState.currentPage--;
        fetchOrders();
    });

    $("#ordersNextPage")?.addEventListener("click", () => {
        if (ordersState.currentPage >= ordersState.totalPages) return;

        ordersState.currentPage++;
        fetchOrders();
    });

    // Refresh.
    $("#refreshOrdersBtn")?.addEventListener(
        "click",
        refreshOrdersPage
    );

    // View order.
    $("#ordersTableBody")?.addEventListener("click", event => {
        const button = event.target.closest("[data-view-order]");

        if (!button) return;

        openOrderDetails(button.dataset.viewOrder);
    });

    $("#orderDetailsContent")?.addEventListener("click", event => {
        if (event.target.closest("#saveAndPrintShippingLabel")) saveAndPrintShippingLabel();
        if (event.target.closest("[data-print-shipping-label]")) printSavedShippingLabel();
    });

    // Save status.
    $("#saveOrderStatusBtn")?.addEventListener(
        "click",
        saveOrderStatus
    );

    // Close modal.
    $("#closeOrderDetailsBtn")?.addEventListener(
        "click",
        closeOrderDetails
    );

    $("#closeOrderFooterBtn")?.addEventListener(
        "click",
        closeOrderDetails
    );

    $("#orderDetailsModal")?.addEventListener("click", event => {
        if (event.target.id === "orderDetailsModal") {
            closeOrderDetails();
        }
    });

    document.addEventListener("keydown", event => {
        if (
            event.key === "Escape" &&
            !$("#orderDetailsModal")?.classList.contains("d-none")
        ) {
            closeOrderDetails();
        }
    });

    // Bulk actions.
    setupBulkOrderEvents();

    // Logout.
    $("#logoutBtn")?.addEventListener("click", () => {
        const confirmed = window.confirm(
            "Are you sure you want to log out?"
        );

        if (!confirmed) return;

        sessionStorage.removeItem(ORDERS_CONFIG.tokenKey);
        sessionStorage.removeItem(ORDERS_CONFIG.emailKey);

        window.location.href = "login.html";
    });

    // Sidebar toggle.
    $("#sidebarToggle")?.addEventListener("click", () => {
        $("#adminSidebar")?.classList.toggle("open");
    });
}

/* =========================================================
   INITIALIZATION
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
    if (!checkOrdersAuthentication()) {
        return;
    }

    setupOrdersEvents();
    updateBulkSelectionUI();

    refreshOrdersPage();
});
