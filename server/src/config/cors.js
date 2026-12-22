export function buildCorsConfig({ env, isProduction }) {
  const fallbackOrigins = [
    "https://htcoachingweb.netlify.app",
    "http://localhost:5173",
  ];

  const allowedOrigins = (
    env.ALLOWED_ORIGINS
      ? env.ALLOWED_ORIGINS.split(",").map((origin) => origin.trim())
      : isProduction
        ? []
        : fallbackOrigins
  ).filter(Boolean);
  const previewOrigins = (
    env.PREVIEW_ORIGINS
      ? env.PREVIEW_ORIGINS.split(",").map((origin) => origin.trim())
      : []
  ).filter(Boolean);

  const corsOptions = {
    origin: (origin, callback) => {
      // Cho phép request không có origin (Postman, mobile app, server-to-server)
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Preview deploys: chỉ cho phép origins được khai báo rõ trong env
      if (previewOrigins.includes(origin)) {
        return callback(null, true);
      }

      const error = new Error("Origin denied by CORS policy");
      error.status = 403;
      error.code = "CORS_ORIGIN_DENIED";
      return callback(error);
    },
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
      "X-Request-Id",
      "Traceparent",
    ],
    exposedHeaders: [
      "X-CSRF-Token",
      "X-Request-Id",
      "X-Trace-Id",
      "X-AI-Conversation-Id",
    ],
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  };

  return { corsOptions, allowedOrigins, previewOrigins };
}
