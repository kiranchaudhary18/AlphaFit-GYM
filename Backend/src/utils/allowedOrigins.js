const normalizeOrigin = (value) => {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
};

export const getAllowedOrigins = () => {
  const configuredOrigins = [
    process.env.FRONTEND_URL,
    process.env.ADMIN_URL,
    process.env.CORS_ORIGIN,
  ]
    .filter(Boolean)
    .flatMap((value) => value.split(','))
    .map((origin) => normalizeOrigin(origin.trim()))
    .filter(Boolean);

  const defaultOrigins =
    configuredOrigins.length > 0
      ? configuredOrigins
      : ['http://localhost:3000'];
  const developmentOrigins =
    process.env.NODE_ENV === 'development'
      ? ['http://localhost:3000', 'http://localhost:3001']
      : [];

  return [...new Set([...defaultOrigins, ...developmentOrigins])];
};
