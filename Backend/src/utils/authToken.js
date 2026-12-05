import jwt from 'jsonwebtoken';

const TOKEN_ISSUER = 'alphafit-gym-api';
const TOKEN_AUDIENCE = 'alphafit-gym-client';
const TOKEN_COOKIE_NAME = 'alphafit_token';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.trim() !== secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }

  return secret;
};

const getExpiresIn = () => process.env.JWT_EXPIRES_IN || '1d';

const getCookieMaxAge = () => {
  const expiresIn = getExpiresIn();
  const match = /^(\d+)(s|m|h|d)$/.exec(expiresIn);

  if (!match) {
    const seconds = Number(expiresIn);
    if (Number.isSafeInteger(seconds) && seconds > 0) {
      return seconds * 1000;
    }

    throw new Error('JWT_EXPIRES_IN must be seconds or a value such as 15m, 1h, or 1d.');
  }

  const unitsInSeconds = { s: 1, m: 60, h: 3600, d: 86400 };
  const maxAge = Number(match[1]) * unitsInSeconds[match[2]] * 1000;
  if (!Number.isSafeInteger(maxAge) || maxAge <= 0) {
    throw new Error('JWT_EXPIRES_IN must be a positive, safe duration.');
  }
  return maxAge;
};

export const assertAuthConfiguration = () => {
  getJwtSecret();
  getCookieMaxAge();
};

export const createAuthToken = (user) =>
  jwt.sign(
    {
      role: user.role,
      version: user.tokenVersion || 0,
    },
    getJwtSecret(),
    {
      subject: user.id,
      expiresIn: getExpiresIn(),
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
    },
  );

export const verifyAuthToken = (token) =>
  jwt.verify(token, getJwtSecret(), {
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
  });

const cookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  path: '/api',
});

export const setAuthCookie = (res, token) => {
  res.clearCookie(TOKEN_COOKIE_NAME, {
    ...cookieOptions(),
    path: '/api/auth',
  });
  res.cookie(TOKEN_COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: getCookieMaxAge(),
  });
};

export const clearAuthCookie = (res) => {
  res.clearCookie(TOKEN_COOKIE_NAME, cookieOptions());
  res.clearCookie(TOKEN_COOKIE_NAME, {
    ...cookieOptions(),
    path: '/api/auth',
  });
};

export const getAuthCookieName = () => TOKEN_COOKIE_NAME;
