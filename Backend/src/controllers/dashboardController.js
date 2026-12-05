import Membership from '../models/Membership.js';
import MembershipPlan from '../models/MembershipPlan.js';
import Payment from '../models/Payment.js';
import User from '../models/User.js';
import { dateRangeMatch, getDashboardQuery, isoDate } from '../utils/dashboardQuery.js';

const verifiedPaymentMatch = (currency, range) => ({
  status: 'success',
  currency,
  verifiedAt: { $gte: range.from, $lt: range.to },
  membershipId: { $type: 'objectId' },
});

const paginateResponse = (page, limit, total) => ({
  page,
  limit,
  total,
  pages: Math.ceil(total / limit),
});

const queryError = (res, error) =>
  res.status(400).json({ status: 'error', message: error });

export const getDashboardStats = async (req, res) => {
  const range = getDashboardQuery(req.query);
  if (range.error) return queryError(res, range.error);

  const now = new Date();
  const upcomingStart = range.from > now ? range.from : now;
  const upcomingEnd = range.to > upcomingStart
    ? range.to
    : new Date(upcomingStart.getTime() + 30 * 24 * 60 * 60 * 1000);
  const paymentRange = { from: range.from, to: range.to };
  const successfulMatch = verifiedPaymentMatch(range.currency, paymentRange);
  const [
    totalRegisteredUsers,
    registeredUsersInPeriod,
    totalActiveMembers,
    totalExpiredMemberships,
    totalUpcomingMembershipExpiries,
    totalPendingManualQrPayments,
    successfulPayments,
    totalFailedPayments,
    revenue,
    monthlyRevenue,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments(dateRangeMatch('createdAt', range.from, range.to)),
    Membership.countDocuments({
      status: 'active',
      startDate: { $lte: now },
      endDate: { $gt: now },
    }),
    Membership.countDocuments({ status: 'expired' }),
    Membership.countDocuments({
      status: { $in: ['active', 'scheduled'] },
      endDate: { $gt: upcomingStart, $lt: upcomingEnd },
    }),
    Payment.countDocuments({ paymentMethod: 'upi_qr', status: 'pending' }),
    Payment.aggregate([
      { $match: successfulMatch },
      { $group: { _id: { $ifNull: ['$razorpayPaymentId', '$_id'] } } },
      { $count: 'count' },
    ]),
    Payment.countDocuments({
      status: 'failed',
      currency: range.currency,
      ...dateRangeMatch('createdAt', range.from, range.to),
    }),
    Payment.aggregate([
      { $match: successfulMatch },
      { $group: { _id: { $ifNull: ['$razorpayPaymentId', '$_id'] }, amount: { $first: '$amount' } } },
      { $group: { _id: null, amount: { $sum: '$amount' } } },
    ]),
    Payment.aggregate([
      { $match: successfulMatch },
      {
        $group: {
          _id: { payment: { $ifNull: ['$razorpayPaymentId', '$_id'] }, month: { $dateToString: { format: '%Y-%m', date: '$verifiedAt', timezone: 'UTC' } } },
          amount: { $first: '$amount' },
        },
      },
      { $group: { _id: '$_id.month', amount: { $sum: '$amount' } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, month: '$_id', revenue: '$amount' } },
    ]),
  ]);

  return res.status(200).json({
    status: 'ok',
    period: { from: isoDate(range.from), to: isoDate(range.to), currency: range.currency },
    stats: {
      totalRegisteredUsers,
      registeredUsersInPeriod,
      totalActiveMembers,
      totalExpiredMemberships,
      totalUpcomingMembershipExpiries,
      totalPendingManualQrPayments,
      totalSuccessfulPayments: successfulPayments[0]?.count || 0,
      totalFailedPayments,
      totalRevenue: revenue[0]?.amount || 0,
      monthlyRevenue,
    },
  });
};

export const getDashboardRevenue = async (req, res) => {
  const range = getDashboardQuery(req.query, { defaultDays: 365 });
  if (range.error) return queryError(res, range.error);

  const match = verifiedPaymentMatch(range.currency, range);
  const [summary, months] = await Promise.all([
    Payment.aggregate([
      { $match: match },
      { $group: { _id: { $ifNull: ['$razorpayPaymentId', '$_id'] }, amount: { $first: '$amount' } } },
      { $group: { _id: null, revenue: { $sum: '$amount' }, payments: { $sum: 1 } } },
    ]),
    Payment.aggregate([
      { $match: match },
      {
        $group: {
          _id: {
            payment: { $ifNull: ['$razorpayPaymentId', '$_id'] },
            month: { $dateToString: { format: '%Y-%m', date: '$verifiedAt', timezone: 'UTC' } },
          },
          amount: { $first: '$amount' },
        },
      },
      { $group: { _id: '$_id.month', revenue: { $sum: '$amount' }, payments: { $sum: 1 } } },
      { $sort: { _id: 1 } },
      { $project: { _id: 0, month: '$_id', revenue: 1, payments: 1 } },
    ]),
  ]);
  return res.status(200).json({
    status: 'ok',
    period: { from: isoDate(range.from), to: isoDate(range.to), currency: range.currency },
    revenue: {
      total: summary[0]?.revenue || 0,
      successfulPayments: summary[0]?.payments || 0,
      monthly: months,
    },
  });
};

export const getRecentDashboardMembers = async (req, res) => {
  const range = getDashboardQuery(req.query);
  if (range.error) return queryError(res, range.error);
  const filter = dateRangeMatch('createdAt', range.from, range.to);
  const [members, total] = await Promise.all([
    User.find(filter)
      .select('fullName email phone profileImage role createdAt')
      .sort({ createdAt: -1, _id: -1 })
      .skip((range.page - 1) * range.limit)
      .limit(range.limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  return res.status(200).json({
    status: 'ok',
    period: { from: isoDate(range.from), to: isoDate(range.to) },
    members,
    pagination: paginateResponse(range.page, range.limit, total),
  });
};

export const getRecentDashboardPayments = async (req, res) => {
  const range = getDashboardQuery(req.query);
  if (range.error) return queryError(res, range.error);
  if (req.query.type && !['successful', 'submissions'].includes(req.query.type)) {
    return queryError(res, 'type must be successful or submissions.');
  }
  const recentSuccessful = req.query.type !== 'submissions';
  const filter = recentSuccessful
    ? verifiedPaymentMatch(range.currency, range)
    : {
        currency: range.currency,
        ...dateRangeMatch('createdAt', range.from, range.to),
      };
  if (!recentSuccessful && req.query.type === 'submissions') {
    filter.paymentMethod = 'upi_qr';
  } else if (req.query.status) {
    if (!['pending', 'success', 'failed', 'cancelled', 'rejected'].includes(req.query.status)) {
      return queryError(res, 'status is not a valid payment status.');
    }
    filter.status = req.query.status;
  }

  const sortField = recentSuccessful ? 'verifiedAt' : 'createdAt';
  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .select('userId membershipId membershipPlanId paymentMethod amount currency transactionId status verifiedAt createdAt paymentDate')
      .sort({ [sortField]: -1, _id: -1 })
      .skip((range.page - 1) * range.limit)
      .limit(range.limit)
      .populate('userId', 'fullName email')
      .populate('membershipPlanId', 'name')
      .lean(),
    Payment.countDocuments(filter),
  ]);
  return res.status(200).json({
    status: 'ok',
    kind: recentSuccessful ? 'successful' : 'submissions',
    period: { from: isoDate(range.from), to: isoDate(range.to), currency: range.currency },
    payments,
    pagination: paginateResponse(range.page, range.limit, total),
  });
};

export const getDashboardMembershipOverview = async (req, res) => {
  const range = getDashboardQuery(req.query);
  if (range.error) return queryError(res, range.error);
  const upcomingFilter = {
    status: { $in: ['active', 'scheduled'] },
    endDate: {
      $gte: range.from > new Date() ? range.from : new Date(),
      $lt: range.to > new Date()
        ? new Date(Math.min(range.to.getTime(), Date.now() + 90 * 24 * 60 * 60 * 1000))
        : new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  };
  const [popularity, upcomingExpiries, upcomingTotal, counts] = await Promise.all([
    Membership.aggregate([
      { $match: { ...dateRangeMatch('createdAt', range.from, range.to), status: { $ne: 'cancelled' } } },
      { $group: { _id: '$membershipPlanId', memberships: { $sum: 1 } } },
      { $sort: { memberships: -1, _id: 1 } },
      { $limit: 100 },
      {
        $lookup: {
          from: MembershipPlan.collection.name,
          localField: '_id',
          foreignField: '_id',
          as: 'plan',
        },
      },
      { $unwind: { path: '$plan', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          membershipPlanId: '$_id',
          planName: { $ifNull: ['$plan.name', 'Deleted plan'] },
          memberships: 1,
        },
      },
    ]),
    Membership.find(upcomingFilter)
      .select('userId membershipPlanId startDate endDate status')
      .sort({ endDate: 1 })
      .skip((range.page - 1) * range.limit)
      .limit(range.limit)
      .populate('userId', 'fullName email')
      .populate('membershipPlanId', 'name')
      .lean(),
    Membership.countDocuments(upcomingFilter),
    Membership.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
        },
      },
      { $project: { _id: 0, status: '$_id', count: 1 } },
    ]),
  ]);
  return res.status(200).json({
    status: 'ok',
    period: { from: isoDate(range.from), to: isoDate(range.to) },
    membershipPlanPopularity: popularity,
    upcomingExpiries,
    upcomingExpiriesPagination: paginateResponse(range.page, range.limit, upcomingTotal),
    statusCounts: Object.fromEntries(counts.map(({ status, count }) => [status, count])),
  });
};
