const jwt = require('jsonwebtoken');

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET ist nicht gesetzt');
  return s;
};

const signToken = (user) =>
  jwt.sign({ sub: user.id, mail: user.mail }, secret(), { expiresIn: '30d' });

const requireAuth = (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Nicht angemeldet' });
  }
  try {
    const payload = jwt.verify(token, secret());
    req.userId = payload.sub;
    return next();
  } catch {
    return res.status(401).json({ error: 'Token ungueltig oder abgelaufen' });
  }
};

module.exports = { signToken, requireAuth };
