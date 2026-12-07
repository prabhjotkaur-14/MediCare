const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const COOKIE_NAME = 'token';
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  JWT_SECRET = crypto.randomBytes(48).toString('hex');
  console.warn('⚠️  JWT_SECRET missing or shorter than 32 characters in .env. Using a temporary random secret');
  console.warn('   (everyone will be logged out when the server restarts). Set JWT_SECRET in .env to fix this.');
}
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';
const COOKIE_MAX_AGE = Number(process.env.COOKIE_MAX_AGE_HOURS || 24) * 60 * 60 * 1000;

const cookieOptions = {
  httpOnly: true,                                // JavaScript cannot read it (XSS-safe)
  sameSite: 'lax',
  secure: process.env.COOKIE_SECURE === 'true',  // set true only when the site runs on HTTPS
  path: '/'
};

function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, name: user.name, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: COOKIE_MAX_AGE });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions);
}

// Token can come from "Authorization: Bearer <token>" (Postman / API clients)
// or from the httpOnly cookie (browser pages).
function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return req.cookies ? req.cookies[COOKIE_NAME] : undefined;
}

function decode(req) {
  const token = readToken(req);
  if (!token) return null;
  try {
    const p = jwt.verify(token, JWT_SECRET);
    return { id: p.sub, role: p.role, name: p.name, email: p.email };
  } catch {
    return null;
  }
}

// For JSON API routes.
function requireAuth(...roles) {
  return (req, res, next) => {
    const user = decode(req);
    if (!user) return res.status(401).json({ message: 'Please log in first (missing or expired token).' });
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ message: 'You do not have permission for this action.' });
    req.user = user;
    next();
  };
}

// For HTML pages: redirect to a login page instead of returning JSON.
function requirePage(roles, loginPage) {
  return (req, res, next) => {
    const user = decode(req);
    if (!user || !roles.includes(user.role)) return res.redirect(loginPage);
    req.user = user;
    res.set('Cache-Control', 'no-store');
    next();
  };
}

module.exports = { signToken, setAuthCookie, clearAuthCookie, requireAuth, requirePage, decode };
