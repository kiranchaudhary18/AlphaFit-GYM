const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.auth || !allowedRoles.includes(req.auth.role)) {
    return res.status(403).json({
      status: 'error',
      message: 'You do not have permission to access this resource.',
    });
  }

  return next();
};

export const requireAdmin = requireRole('admin');

export default requireRole;
