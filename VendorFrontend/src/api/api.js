export const BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

// testers: opening any page with ?bypass=KEY saves the key on this device
const bypassFromUrl = new URLSearchParams(window.location.search).get("bypass");
if (bypassFromUrl) {
  localStorage.setItem("moonstore_bypass", bypassFromUrl);
}

// Helper Headers
const getAuthHeaders = () => {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const getAdminHeaders = () => {
  const adminToken = localStorage.getItem("moonstore_admin_token");
  return adminToken ? { "admin-key": adminToken } : {};
};

export const getSellerToken = () => localStorage.getItem("token") || "";
export const getAdminToken = () => localStorage.getItem("moonstore_admin_token") || "";

const ADMIN_LOGIN_PATH = "/admin/login"; 
// Core Fetch Wrapper handling Timeouts & Global 503 Maintenance Mode
const fetchWithTimeout = async (url, options = {}, timeout = 30000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  // Automatically attach default JSON Content-Type unless body is FormData
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(!isFormData && { "Content-Type": "application/json" }),
    ...options.headers,
  };

  const bypassKey = localStorage.getItem("moonstore_bypass");
  if (bypassKey) {
    headers["x-maintenance-bypass"] = bypassKey;
  }

  try {
    const res = await fetch(url, { ...options, headers, signal: controller.signal });
    clearTimeout(timer);

    // Global 503 Maintenance Interceptor
    if (res.status === 503) {
      window.dispatchEvent(new Event("maintenance_active"));
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.message || "System is currently under maintenance.");
    }

        // an admin request that is refused means the admin session ended (for example after a server restart)
    if (res.status === 401 && url.includes("/admin/") && !url.endsWith("/admin/login")) {
      localStorage.removeItem("moonstore_admin_token");
      if (window.location.pathname !== ADMIN_LOGIN_PATH) {
        window.location.assign(ADMIN_LOGIN_PATH);
      }
      throw new Error("Your admin session ended. Please log in again.");
    }

    return res;
  } catch (err) {
    clearTimeout(timer);
    if (err.name === "AbortError") {
      throw new Error("Request timed out. Check your connection and try again.");
    }
    throw err;
  }
};

// ================= AUTH =================

export const getVerificationStatus = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/verification/status`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json().catch(() => null);

    if (!json) return { error: "The server did not answer properly. Please try again in a moment." };
    if (!res.ok) return { error: json.message || json.error || "Could not load your setup steps" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load your setup steps" };
  }
};

export const startVerification = async (payload) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/verification/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => null);

    if (!json) return { error: "The server did not answer properly. Please try again in a moment." };
    if (!res.ok) return { error: json.message || json.error || "Verification failed. Please try again." };
    return json;
  } catch (err) {
    return { error: err.message || "Verification failed. Please try again." };
  }
};
export const loginSeller = async (email, password) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/auth/login`, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || json.error || "Login failed" };
    return json;
  } catch (err) {
    return { error: err.message || "Something went wrong." };
  }
};

export const requestSignupConfirmation = async (payload) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/auth/request-signup-confirmation`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not send confirmation email." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not send confirmation email." };
  }
};

export const confirmSignup = async (token) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/auth/confirm-signup`, {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "This link is invalid or has expired." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not confirm your email. Please try again." };
  }
};

export const forgotPassword = async (email) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/auth/forgot-password`, {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not send reset link." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not send reset link. Please try again." };
  }
};

export const resetPassword = async (token, newPassword) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/auth/reset-password`, {
      method: "POST",
      body: JSON.stringify({ token, newPassword }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not reset password." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not reset password. Please try again." };
  }
};

export const getCurrentSeller = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/seller/me`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load seller data." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load seller data." };
  }
};


export const checkSystemStatus = async () => {
  // Pings any public endpoint that triggers your maintenance middleware
  const res = await fetchWithTimeout(`${BASE_URL}/store/test-store`);
  return res;
};

// ================= PAYMENTS =================
export const getBanks = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/banks`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load banks" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load banks. Please try again." };
  }
};

export const verifyAccount = async (accountNumber, bankCode) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/banks/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ accountNumber, bankCode }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Account not found" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not verify account. Please try again." };
  }
};


export const verifyBuyerIdentity = async (conversationId, sessionId, payload) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/verify-identity`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Verification failed" };
    return json;
  } catch (err) {
    return { error: err.message || "Verification failed" };
  }
};

export const confirmDelivery = async (conversationId, sessionId, pin) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/confirm-delivery`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
      body: JSON.stringify({ pin }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not confirm delivery" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not confirm delivery" };
  }
};

export const markOrderShipped = async (conversationId, riderName, riderPhone, packingPhoto) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/mark-shipped`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ riderName, riderPhone, packingPhoto }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not mark as shipped" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not mark as shipped" };
  }
};



// ================= PUBLIC (BUYER & STORE) =================
export const getStore = async (slug) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/store/${slug}`,{
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return {
      error: json.message || "Store not found",
      status: res.status,
      code: json.code
    };
    return json;
  } catch (err) {
    return { error: err.message || "Something went wrong." };
  }
};

export const getProduct = async (slug, productSlug) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/store/${slug}/${productSlug}`,{
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return {
      error: json.message || "Product not found",
      status: res.status,
      code: json.code
    };
    return json;
  } catch (err) {
    return { error: err.message || "Something went wrong." };
  }
};

export const saveBuyerEmail = async (email, sessionId, sellerId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/buyer/save-email`, {
      method: "POST",
      body: JSON.stringify({ email, sessionId, sellerId }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not save email" };
    return json;
  } catch (err) {
    return { error: err.message || "Something went wrong. Please try again." };
  }
};

export const requestBuyerLoginLink = async (email) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/buyer/request-login-link`, {
      method: "POST",
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error || json.message || "Could not send the link" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not send the link. Please try again." };
  }
};

export const consumeBuyerLink = async (token, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/buyer/consume-link`, {
      method: "POST",
      body: JSON.stringify({ token, sessionId }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.error || json.message || "This link is invalid or has expired." };
    return json;
  } catch (err) {
    return { error: err.message || "Something went wrong. Please try again." };
  }
};

export const requestConfirmLink = async (conversationId, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/request-confirm-link`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not send the link" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not send the link. Please try again." };
  }
};

export const continuePayment = async (conversationId, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/continue-payment`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not continue" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not continue. Please try again." };
  }
};

export const getBuyerConversations = async (sessionIds) => {
  try {
    const query = Array.isArray(sessionIds) ? sessionIds.join(",") : sessionIds;
    const res = await fetchWithTimeout(`${BASE_URL}/buyer/conversations?sessionIds=${query}`);
    const json = await res.json();
    if (!res.ok) return { error: json.error || json.message || "Could not load orders" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load orders. Please try again." };
  }
};

export const getSellerConversations = async (slug, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/buyer/conversations/seller/${slug}?sessionId=${sessionId}`);
    const json = await res.json();
    if (!res.ok) return { error: json.error || json.message || "Could not load orders" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load orders. Please try again." };
  }
};

// ================= CHAT =================

export const startConversation = async (slug, sessionId, items, buyerName, buyerEmail, deliveryAddress, deliveryCity, deliveryPhone, deliveryZone) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/start`, {
      method: "POST",
      body: JSON.stringify({ slug, sessionId, items, buyerName, buyerEmail, deliveryAddress, deliveryCity, deliveryPhone, deliveryZone }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to start conversation" };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to start conversation" };
  }
};

export const sendBuyerMessage = async (conversationId, sessionId, content) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/message`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
      body: JSON.stringify({ content, sender: "buyer", sessionId }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to send message" };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to send message" };
  }
};

export const getConversationMessages = async (conversationId, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}`, {
      headers: { "x-session-id": sessionId },
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to load messages" };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to load messages" };
  }
};

export const sendImageMessage = async (conversationId, sessionId, base64Content, sender) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/message`, {
      method: "POST",
      headers: sender === "seller" ? getAuthHeaders() : {},
      body: JSON.stringify({ content: base64Content, sender, sessionId }),
    });
    if (res.status === 413) return { status: 413, error: "Image size too large" };
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to send image" };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to send image" };
  }
};

export const reportConversation = async (conversationId, sessionId, reason, buyerPhone) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/report`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
      body: JSON.stringify({ reason, buyerPhone }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to submit report" };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to submit report" };
  }
};

export const getSellerInbox = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/seller/inbox`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to load inbox" };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to load inbox" };
  }
};

export const getSellerChatMessages = async (conversationId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/seller/messages/${conversationId}`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to load messages" };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to load messages" };
  }
};

export const sendSellerMessage = async (conversationId, content) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/message`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ content, sender: "seller" }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to send message" };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to send message" };
  }
};

export const sellerCancelOrder = async (conversationId, reason, note) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/seller-cancel`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ reason, note }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not cancel the order" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not cancel the order. Please try again." };
  }
};

// ================= PRODUCTS (Protected & Multipart) =================
export const getProducts = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/products`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to fetch products." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to fetch products." };
  }
};

export const createProduct = async (formData) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/products`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: formData, // FormData handles boundary content type automatically
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to create product." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to create product." };
  }
};

export const updateProduct = async (id, formData) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/products/${id}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: formData,
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to update product." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to update product." };
  }
};

export const deleteProduct = async (id) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/products/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to delete product." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to delete product." };
  }
};

// ================= CATEGORIES (Protected) =================
export const getCategories = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/categories`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to fetch categories." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to fetch category." };
  }
};

export const createCategory = async (name) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/categories`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (!res.ok) return { error: data.message || "Failed to create category." };
    return data;
  } catch (err) {
    return { error: err.message || "Failed to create category." };
  }
};

export const updateCategory = async (id, name) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/categories/${id}`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ name }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to update category." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to update category." };
  }
};

export const deleteCategory = async (id) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/categories/${id}`, {
      method: "DELETE",
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to delete category." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to delete category." };
  }
};

// ================= STORE & SELLER ACCOUNT =================
export const updateStoreSettings = async (formData) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/store/settings`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: formData,
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to update store settings." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to update store settings." };
  }
};

export const changeSellerPassword = async (currentPassword, newPassword) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/seller/change-password`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to change password." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to change password." };
  }
};

export const deleteSellerAccount = async (reasonCategory, reason, password) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/seller/account`, {
      method: "DELETE",
      headers: getAuthHeaders(),
      body: JSON.stringify({reasonCategory, reason, password}),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to delete seller account." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to delete seller account." };
  }
};

// ================= ANALYTICS =================
export const trackStoreVisit = async ({ sellerId, sessionId, referrer }) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/analytics/store-visit`, {
      method: "POST",
      body: JSON.stringify({ sellerId, sessionId, referrer }),
    });
    return await res.json();
  } catch {
    return { error: "Failed to track store visit" };
  }
};

export const trackProductClick = async ({ sellerId, productId, sessionId }) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/analytics/product-click`, {
      method: "POST",
      body: JSON.stringify({ sellerId, productId, sessionId }),
    });
    return await res.json();
  } catch {
    return { error: "Failed to track product click" };
  }
};



export const getDashboardOverview = async (period = "7d", from = "", to = "") => {
  try {
    const query = period === "custom" ? `period=custom&from=${from}&to=${to}` : `period=${period}`;
    const res = await fetchWithTimeout(`${BASE_URL}/analytics/overview?${query}`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json().catch(() => null);

    if (!json) return { error: "The server did not answer properly. Please try again in a moment." };
    if (!res.ok) return { error: json.error || json.message || "Could not load the dashboard" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load the dashboard" };
  }
};
// ================= REVIEWS =================

export const getOrderReviewStatus = async (conversationId, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/reviews/order/${conversationId}`, {
      headers: { "x-session-id": sessionId },
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load the review form" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load the review form" };
  }
};

export const submitOrderReview = async (conversationId, sessionId, payload) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/reviews/order/${conversationId}`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not send your review" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not send your review. Please try again." };
  }
};

export const getProductReviews = async (productId, page = 1) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/reviews/product/${productId}?page=${page}`);
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load reviews" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load reviews" };
  }
};

export const getStoreReviewSummary = async (sellerId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/reviews/store/${sellerId}`);
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load the store rating" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load the store rating" };
  }
};

export const getSellerOrderReview = async (conversationId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/reviews/seller/order/${conversationId}`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load the review" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load the review" };
  }
};

export const replyToOrderReview = async (conversationId, text) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/reviews/seller/order/${conversationId}/reply`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ text }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not send your reply" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not send your reply. Please try again." };
  }
};

export const getReviewsAdmin = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/reviews/admin/list`, {
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load reviews" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load reviews" };
  }
};

export const removeReviewAdmin = async (reviewId, reason) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/reviews/admin/${reviewId}/remove`, {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ reason }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not remove the review" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not remove the review. Please try again." };
  }
};


// ================= ADMIN =================
export const adminLogin = async (passkey) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/login`, {
      method: "POST",
      body: JSON.stringify({ passkey }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Login failed" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not log in. Please try again." };
  }
};

export const getReportedConversationsAdmin = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/reports`, {
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load reports" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load reports. Please try again." };
  }
};

export const getAllSellers = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/sellers`, {
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load sellers" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load sellers. Please try again." };
  }
};

export const activateStore = async (email) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/activate`, {
      method: "PUT",
      headers: getAdminHeaders(),
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not activate store" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not activate store. Please try again." };
  }
};

export const deactivateStore = async (email) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/deactivate`, {
      method: "PUT",
      headers: getAdminHeaders(),
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not deactivate store" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not deactivate store. Please try again." };
  }
};

export const deleteSellerAdmin = async (email) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/delete-seller`, {
      method: "DELETE",
      headers: getAdminHeaders(),
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not delete seller" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not delete seller. Please try again." };
  }
};



export const adminLogout = async () => {
  try {
    await fetchWithTimeout(`${BASE_URL}/admin/logout`, {
      method: "POST",
      headers: getAdminHeaders(),
    });
  } catch {
    // Fail silently on logout
  }
};

export const getRevenueSummaryAdmin = async (startDate, endDate) => {
  try {
    let url = `${BASE_URL}/admin/revenue-summary`;
    const params = new URLSearchParams();
    if (startDate) params.append("startDate", startDate);
    if (endDate) params.append("endDate", endDate);
    if (params.toString()) url += `?${params.toString()}`;

    const res = await fetchWithTimeout(url, { headers: getAdminHeaders() });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load revenue" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load revenue. Please try again." };
  }
};
export const getInsightsAdmin = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/insights`, {
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load insights" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load insights. Please try again." };
  }
};

export const getExitSurveys = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/exit-surveys`, {
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to fetch exit surveys." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to fetch exit surveys." };
  }
};

export const getDisputedConversationsAdmin = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/disputes`, {
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load disputes" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load disputes. Please try again." };
  }
};

export const getDisputeDetailAdmin = async (conversationId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/disputes/${conversationId}`, {
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load dispute" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load dispute. Please try again." };
  }
};

export const sendAdminDisputeMessage = async (conversationId, content) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/disputes/${conversationId}/message`, {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ content }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not send message" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not send message. Please try again." };
  }
};

export const resolveDisputeAdmin = async (conversationId, resolution, splitSellerPercent, splitSellerAmount, note) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/disputes/${conversationId}/resolve`, {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ resolution, splitSellerPercent, splitSellerAmount, note }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not resolve dispute" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not resolve dispute. Please try again." };
  }
};

export const raiseDisputeBuyer = async (conversationId, sessionId, reason, category, answers) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/dispute/buyer`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
      body: JSON.stringify({ reason, category, answers }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not raise dispute" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not raise dispute" };
  }
};

export const raiseDisputeSeller = async (conversationId, reason, category) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/dispute/seller`, {
      method: "POST",
      headers: getAuthHeaders(),
      body: JSON.stringify({ reason, category }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not raise dispute" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not raise dispute" };
  }
};

export const notifyDisputePartiesAdmin = async (conversationId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/disputes/${conversationId}/notify`, {
      method: "POST",
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not notify parties" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not notify parties" };
  }
};

export const cancelDisputeBuyer = async (conversationId, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/dispute/buyer/cancel`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not cancel dispute" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not cancel dispute" };
  }
};

export const cancelDisputeSeller = async (conversationId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/dispute/seller/cancel`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not cancel dispute" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not cancel dispute" };
  }
};


export const updateDeliveryOptions = async (options) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/seller/delivery-options`, {
      method: "PUT",
      headers: getAuthHeaders(),
      body: JSON.stringify({ options }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Failed to save delivery options." };
    return json;
  } catch (err) {
    return { error: err.message || "Failed to save delivery options." };
  }
};



export const changeBankAccount = async (password, accountNumber, bankCode, bankName) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/seller/bank-account`, {
      method: "PUT",
      headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ password, accountNumber, bankCode, bankName }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not change bank account." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not change bank account." };
  }
};


export const refreshPaymentDetails = async (conversationId, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/chat/${conversationId}/refresh-payment`, {
      method: "POST",
      headers: { "x-session-id": sessionId },
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not get new payment details" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not get new payment details" };
  }
};


export const setWeeklyReportEmail = async (on) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/analytics/weekly-report/email`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ on }),
    });
    const json = await res.json().catch(() => null);

    if (!json) return { error: "The server did not answer properly. Please try again in a moment." };
    if (!res.ok) return { error: json.error || json.message || "Could not save your choice" };
    return json;
  } catch (err) {
    return { error: err.message || "Could not save your choice" };
  }
};

export const removeSellerPush = async (endpoint) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/push/seller/unsubscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ endpoint }),
    });
    return await readPushAnswer(res, "Could not turn off notifications");
  } catch (err) {
    return { error: err.message || "Could not turn off notifications" };
  }
};


// Add these five to src/api/api.js (BASE_URL, getAuthHeaders and fetchWithTimeout already exist there)

const readPushAnswer = async (res, fallback) => {
  const json = await res.json().catch(() => null);

  if (!json) return { error: "The server did not answer properly. Please try again in a moment." };
  if (!res.ok) return { error: json.error || json.message || fallback };
  return json;
};

export const getPushPublicKey = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/push/public-key`);
    return await readPushAnswer(res, "Notifications are not available right now");
  } catch (err) {
    return { error: err.message || "Notifications are not available right now" };
  }
};

export const saveSellerPush = async (subscription) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/push/seller/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ subscription }),
    });
    return await readPushAnswer(res, "Could not turn on notifications");
  } catch (err) {
    return { error: err.message || "Could not turn on notifications" };
  }
};

export const saveBuyerPush = async (orders, subscription) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/push/buyer/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscription, orders: orders.slice(0, 30) }),
    });
    return await readPushAnswer(res, "Could not turn on notifications");
  } catch (err) {
    return { error: err.message || "Could not turn on notifications" };
  }
};

// the buyer app asks for a 6 digit code by email, then types it in
export const requestBuyerLoginCode = async (email) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/buyer-code/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    return await readPushAnswer(res, "Could not send the code");
  } catch (err) {
    return { error: err.message || "Could not send the code" };
  }
};

export const verifyBuyerLoginCode = async (email, code, sessionId) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/buyer-code/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, code, sessionId }),
    });
    return await readPushAnswer(res, "That code is wrong or has expired.");
  } catch (err) {
    return { error: err.message || "Could not check the code" };
  }
};

// anyone: ask what data MoonStore holds
export const submitPrivacyRequest = async (data) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/privacy/request`, {
      method: "POST",
      body: JSON.stringify(data),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not send your request." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not send your request. Please try again." };
  }
};

// seller: download my own data
export const getMyData = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/privacy/my-data`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load your data." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load your data. Please try again." };
  }
};

export const getPrivacyRequestsAdmin = async () => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/privacy-requests`, {
      headers: getAdminHeaders(),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not load requests." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not load requests." };
  }
};

export const updatePrivacyRequestAdmin = async (id, status, note) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/privacy-requests/${id}`, {
      method: "PUT",
      headers: getAdminHeaders(),
      body: JSON.stringify({ status, note }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not update the request." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not update the request." };
  }
};

export const exportPersonDataAdmin = async (type, email) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/privacy/export`, {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ type, email }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not export the data." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not export the data." };
  }
};

export const anonymiseBuyerAdmin = async (email) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/admin/privacy/anonymise-buyer`, {
      method: "POST",
      headers: getAdminHeaders(),
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not remove the buyer's details." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not remove the buyer's details." };
  }
};


export const confirmBankChange = async (token) => {
  try {
    const res = await fetchWithTimeout(`${BASE_URL}/bank-change/confirm`, {
      method: "POST",
      body: JSON.stringify({ token }),
    });
    const json = await res.json();
    if (!res.ok) return { error: json.message || "Could not confirm the change." };
    return json;
  } catch (err) {
    return { error: err.message || "Could not confirm the change. Please try again." };
  }
};