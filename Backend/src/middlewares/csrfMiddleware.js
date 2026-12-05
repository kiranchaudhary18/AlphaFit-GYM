import { getAllowedOrigins } from '../utils/allowedOrigins.js';

const csrfMiddleware = (req, res, next) => {
  const origin = req.get('origin');
  const referer = req.get('referer');

  if (!origin && !referer) {
    return next();
  }

  let requestOrigin = origin;
  if (!requestOrigin) {
    try {
      requestOrigin = new URL(referer).origin;
    } catch {
      requestOrigin = null;
    }
  }

  if (!requestOrigin || !getAllowedOrigins().includes(requestOrigin)) {
    return res.status(403).json({
      status: 'error',
      message: 'Request origin is not allowed.',
    });
  }

  return next();
};

export default csrfMiddleware;
