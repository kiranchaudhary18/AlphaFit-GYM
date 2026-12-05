import MembershipPlan from '../models/MembershipPlan.js';

const planNotFound = (res) =>
  res.status(404).json({
    status: 'error',
    message: 'Membership plan not found.',
  });

export const listActivePlans = async (_req, res) => {
  const plans = await MembershipPlan.find({ isActive: true }).sort({ price: 1, name: 1 }).lean();
  return res.status(200).json({ status: 'ok', plans });
};

export const getActivePlan = async (req, res) => {
  const plan = await MembershipPlan.findOne({
    _id: req.params.planId,
    isActive: true,
  }).lean();
  if (!plan) return planNotFound(res);
  return res.status(200).json({ status: 'ok', plan });
};

export const listAllPlans = async (_req, res) => {
  const plans = await MembershipPlan.find().sort({ createdAt: -1 }).lean();
  return res.status(200).json({ status: 'ok', plans });
};

export const createPlan = async (req, res) => {
  const plan = await MembershipPlan.create(req.body);
  return res.status(201).json({
    status: 'ok',
    message: 'Membership plan created.',
    plan,
  });
};

export const updatePlan = async (req, res) => {
  const plan = await MembershipPlan.findByIdAndUpdate(
    req.params.planId,
    { $set: req.body },
    { new: true, runValidators: true },
  );
  if (!plan) return planNotFound(res);
  return res.status(200).json({
    status: 'ok',
    message: 'Membership plan updated.',
    plan,
  });
};
