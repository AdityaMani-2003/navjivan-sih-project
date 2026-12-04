// Centralized sanitized logger that redacts sensitive headers, passwords, and tokens

const SENSITIVE_KEYS = ["authorization", "password", "passwordhash", "token", "refreshtoken", "secret"];

const sanitize = (data) => {
  if (!data || typeof data !== "object") return data;
  if (Array.isArray(data)) return data.map(sanitize);

  const sanitized = {};
  for (const [key, value] of Object.entries(data)) {
    if (SENSITIVE_KEYS.includes(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "object" && value !== null) {
      sanitized[key] = sanitize(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
};

export const logger = {
  info: (...args) => {
    if (process.env.NODE_ENV !== "test") {
      console.log(...args.map((a) => (typeof a === "object" ? sanitize(a) : a)));
    }
  },
  warn: (...args) => {
    if (process.env.NODE_ENV !== "test") {
      console.warn(...args.map((a) => (typeof a === "object" ? sanitize(a) : a)));
    }
  },
  error: (...args) => {
    if (process.env.NODE_ENV !== "test") {
      console.error(...args.map((a) => (typeof a === "object" ? sanitize(a) : a)));
    }
  },
};

export default logger;
