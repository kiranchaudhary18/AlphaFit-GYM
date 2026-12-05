import mongoose from 'mongoose';
import Membership from '../models/Membership.js';
import MembershipPlan from '../models/MembershipPlan.js';
import User from '../models/User.js';
import {
  createManualMembership,
  extendMembership,
  cancelMembership,
  refreshMembershipStatuses,
} from '../services/membershipService.js';

const toMembershipResponse = (membership) => ({
  id: membership._id,
  userId: membership.userId,
  membershipPlanId: membership.membershipPlanId,
  startDate: membership.startDate,
  endDate: membership.endDate,
  status: membership.status,
  paymentId: membership.paymentId || null,
  createdBy: membership.createdBy || null,
  activationSource: membership.activationSource,
  renewedFromMembershipId: membership.renewedFromMembershipId || null,
  cancelledBy: membership.cancelledBy || null,
  cancelledAt: membership.cancelledAt || null,
  cancellationReason: membership.cancellationReason || '',
  createdAt: membership.createdAt,
  updatedAt: membership.updatedAt,
});

export const getMyMembership = async (req, res) => {
  const now = new Date();
  await refreshMembershipStatuses(req.auth.userId);
  const [current, upcoming, latest] = await Promise.all([
    Membership.findOne({
      userId: req.auth.userId,
      status: 'active',
      startDate: { $lte: now },
      endDate: { $gt: now },
    })
      .sort({ endDate: -1 })
      .populate('membershipPlanId', 'name description durationInDays price benefits'),
    Membership.findOne({
      userId: req.auth.userId,
      status: 'scheduled',
      startDate: { $gt: now },
      endDate: { $gt: now },
    })
      .sort({ startDate: 1 })
      .populate('membershipPlanId', 'name description durationInDays price benefits'),
    Membership.findOne({ userId: req.auth.userId })
      .sort({ createdAt: -1 })
      .populate('membershipPlanId', 'name description durationInDays price benefits'),
  ]);

  return res.status(200).json({
    status: 'ok',
    current: current ? toMembershipResponse(current) : null,
    upcoming: upcoming ? toMembershipResponse(upcoming) : null,
    latest: latest ? toMembershipResponse(latest) : null,
  });
};

export const getMyMembershipHistory = async (req, res) => {
  await refreshMembershipStatuses(req.auth.userId);
  const memberships = await Membership.find({ userId: req.auth.userId })
    .sort({ startDate: -1, createdAt: -1 })
    .populate('membershipPlanId', 'name description durationInDays price benefits')
    .lean();

  return res.status(200).json({
    status: 'ok',
    memberships: memberships.map(toMembershipResponse),
  });
};

export const listMemberships = async (req, res) => {
  const filter = {};
  if (
    req.query.notRenewed !== undefined &&
    !['true', 'false'].includes(req.query.notRenewed)
  ) {
    return res.status(400).json({
      status: 'error',
      message: 'notRenewed must be true or false.',
    });
  }
  if (req.query.userId) {
    if (!mongoose.isValidObjectId(req.query.userId)) {
      return res.status(400).json({
        status: 'error',
        message: 'userId must be a valid ID.',
      });
    }
    filter.userId = req.query.userId;
  }
  if (req.query.status) {
    if (!['pending', 'scheduled', 'active', 'expired', 'cancelled'].includes(req.query.status)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid membership status.',
      });
    }
    filter.status = req.query.status;
  }
  if (req.query.membershipPlanId) {
    if (!mongoose.isValidObjectId(req.query.membershipPlanId)) {
      return res.status(400).json({
        status: 'error',
        message: 'membershipPlanId must be a valid ID.',
      });
    }
    filter.membershipPlanId = req.query.membershipPlanId;
  }

  if (req.query.notRenewed === 'true' && req.query.status !== 'expired') {
    return res.status(400).json({
      status: 'error',
      message: 'notRenewed can only be used with status=expired.',
    });
  }

  await refreshMembershipStatuses(filter.userId);

  if (req.query.notRenewed === 'true') {
    const membershipMatch = {
      'membership.status': 'expired',
      ...(filter.userId ? { _id: new mongoose.Types.ObjectId(filter.userId) } : {}),
      ...(filter.membershipPlanId
        ? { 'membership.membershipPlanId': new mongoose.Types.ObjectId(filter.membershipPlanId) }
        : {}),
    };
    const memberships = await Membership.aggregate([
      { $sort: { userId: 1, startDate: -1, createdAt: -1 } },
      { $group: { _id: '$userId', membership: { $first: '$$ROOT' } } },
      { $match: membershipMatch },
      { $replaceRoot: { newRoot: '$membership' } },
      { $sort: { createdAt: -1 } },
      { $limit: 500 },
      {
        $lookup: {
          from: User.collection.name,
          localField: 'userId',
          foreignField: '_id',
          as: 'userId',
        },
      },
      { $unwind: { path: '$userId', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: MembershipPlan.collection.name,
          localField: 'membershipPlanId',
          foreignField: '_id',
          as: 'membershipPlanId',
        },
      },
      { $unwind: { path: '$membershipPlanId', preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 1,
          userId: {
            _id: '$userId._id',
            fullName: '$userId.fullName',
            email: '$userId.email',
            phone: '$userId.phone',
          },
          membershipPlanId: {
            _id: '$membershipPlanId._id',
            name: '$membershipPlanId.name',
            durationInDays: '$membershipPlanId.durationInDays',
            price: '$membershipPlanId.price',
          },
          startDate: 1,
          endDate: 1,
          status: 1,
          paymentId: 1,
          createdBy: 1,
          activationSource: 1,
          renewedFromMembershipId: 1,
          cancelledBy: 1,
          cancelledAt: 1,
          cancellationReason: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    ]);

    return res.status(200).json({
      status: 'ok',
      memberships: memberships.map(toMembershipResponse),
    });
  }

  const memberships = await Membership.find(filter)
    .sort({ createdAt: -1 })
    .limit(500)
    .populate('userId', 'fullName email phone')
    .populate('membershipPlanId', 'name durationInDays price')
    .populate('createdBy', 'fullName email')
    .lean();

  return res.status(200).json({
    status: 'ok',
    memberships: memberships.map(toMembershipResponse),
  });
};

export const getAdminMembershipSummary = async (req, res) => {
  const { membershipPlanId } = req.query;
  if (membershipPlanId && !mongoose.isValidObjectId(membershipPlanId)) {
    return res.status(400).json({
      status: 'error',
      message: 'membershipPlanId must be a valid ID.',
    });
  }

  await refreshMembershipStatuses();

  const now = new Date();
  const activeFilter = {
    status: 'active',
    startDate: { $lte: now },
    endDate: { $gt: now },
    ...(membershipPlanId ? { membershipPlanId } : {}),
  };
  const expiredPipeline = [
    { $sort: { userId: 1, startDate: -1, createdAt: -1 } },
    {
      $group: {
        _id: '$userId',
        status: { $first: '$status' },
        endDate: { $first: '$endDate' },
        membershipPlanId: { $first: '$membershipPlanId' },
      },
    },
    {
      $match: {
        status: 'expired',
        endDate: { $lte: now },
        ...(membershipPlanId ? { membershipPlanId: new mongoose.Types.ObjectId(membershipPlanId) } : {}),
      },
    },
    { $count: 'count' },
  ];

  const [active, expiredResults] = await Promise.all([
    Membership.countDocuments(activeFilter),
    Membership.aggregate(expiredPipeline),
  ]);

  return res.status(200).json({
    status: 'ok',
    summary: {
      active,
      expiredNotRenewed: expiredResults[0]?.count || 0,
    },
  });
};

export const createAdminMembership = async (req, res) => {
  const userExists = await User.exists({ _id: req.body.userId });
  if (!userExists) {
    return res.status(404).json({
      status: 'error',
      message: 'User not found.',
    });
  }

  const membership = await createManualMembership({
    userId: req.body.userId,
    membershipPlanId: req.body.membershipPlanId,
    adminId: req.auth.userId,
  });
  return res.status(201).json({
    status: 'ok',
    message: 'Manual membership created.',
    membership: toMembershipResponse(membership),
  });
};

export const extendAdminMembership = async (req, res) => {
  const membership = await extendMembership({
    membershipId: req.params.membershipId,
    adminId: req.auth.userId,
  });
  return res.status(201).json({
    status: 'ok',
    message: 'Membership extension recorded as a new membership history item.',
    membership: toMembershipResponse(membership),
  });
};

export const cancelAdminMembership = async (req, res) => {
  const membership = await cancelMembership({
    membershipId: req.params.membershipId,
    adminId: req.auth.userId,
    reason: req.body.reason,
  });
  return res.status(200).json({
    status: 'ok',
    message: 'Membership cancelled.',
    membership: toMembershipResponse(membership),
  });
};
