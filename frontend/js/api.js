import { API_BASE_URL, TOKEN_STORAGE_KEY } from "./config.js";

export class ApiError extends Error {
  constructor(message, status, code = "API_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage failures in restricted browser modes.
  }
}

export function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage failures in restricted browser modes.
  }
}

function extractErrorPayload(payload, status) {
  const detail = payload?.detail;

  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    return {
      code: detail.code || "API_ERROR",
      message: detail.message || "Terjadi kesalahan pada server.",
    };
  }

  if (Array.isArray(detail) && detail.length > 0) {
    const firstIssue = detail[0];
    const fieldName = Array.isArray(firstIssue.loc)
      ? firstIssue.loc[firstIssue.loc.length - 1]
      : "";
    const message = fieldName
      ? `Input "${fieldName}" tidak valid: ${firstIssue.msg}`
      : firstIssue.msg || "Data yang dikirim tidak valid.";
    return { code: "VALIDATION_ERROR", message };
  }

  if (typeof detail === "string") {
    return { code: "API_ERROR", message: detail };
  }

  if (status >= 500) {
    return { code: "SERVER_ERROR", message: "Terjadi gangguan pada server. Coba lagi nanti." };
  }

  return { code: "API_ERROR", message: "Permintaan tidak dapat diproses." };
}

export async function apiRequest(path, options = {}) {
  const { method = "GET", body, headers = {}, skipAuth = false } = options;
  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  if (!skipAuth) {
    const token = getStoredToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let serializedBody;
  if (body !== undefined && body !== null) {
    requestHeaders["Content-Type"] = "application/json";
    serializedBody = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: requestHeaders,
      body: serializedBody,
    });
  } catch {
    throw new ApiError(
      "Tidak dapat terhubung ke server. Pastikan backend sedang berjalan.",
      0,
      "NETWORK_ERROR"
    );
  }

  if (response.status === 401 && !skipAuth) {
    clearStoredToken();
  }

  if (response.status === 204) {
    return null;
  }

  let payload = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const { code, message } = extractErrorPayload(payload, response.status);
    throw new ApiError(message, response.status, code);
  }

  return payload;
}
