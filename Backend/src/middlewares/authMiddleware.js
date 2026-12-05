import User from '../models/User.js';
import { getAuthCookieName, verifyAuthToken } from '../utils/authToken.js';

const unauthorized = (res) =>
  res.status(401).json({
    status: 'error',
    message: 'Authentication required.',
  });

const authMiddleware = async (req, res, next) => {
  const token = req.cookies?.[getAuthCookieName()];

  if (!token) {
    return unauthorized(res);
  }

  let claims;
  try {
    claims = verifyAuthToken(token);
  } catch {
    return unauthorized(res);
  }

  if (
    typeof claims.sub !== 'string' ||
    !/^[a-f\d]{24}$/i.test(claims.sub) ||
    !['user', 'admin'].includes(claims.role) ||
    typeof claims.version !== 'number' ||
    !Number.isSafeInteger(claims.version) ||
    claims.version < 0
  ) {
    return unauthorized(res);
  }

  const user = await User.findById(claims.sub).select('+tokenVersion +profileImagePublicId');

  if (
    !user ||
    user.isBlocked ||
    user.role !== claims.role ||
    (user.tokenVersion || 0) !== claims.version
  ) {
    return unauthorized(res);
  }

  req.auth = {
    userId: user.id,
    role: user.role,
  };
  req.currentUser = user;
  return next();
};

export default authMiddleware;
