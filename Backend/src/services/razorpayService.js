import Razorpay from 'razorpay';

let client;

const getClient = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    const error = new Error('Razorpay is not configured on the server.');
    error.statusCode = 503;
    throw error;
  }

  if (!client) {
    client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  }
  return client;
};

export const razorpayService = {
  getPublicKeyId() {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      const error = new Error('Razorpay is not configured on the server.');
      error.statusCode = 503;
      throw error;
    }
    return process.env.RAZORPAY_KEY_ID;
  },

  async createOrder({ amount, currency, receipt, notes }) {
    return getClient().orders.create({ amount, currency, receipt, notes });
  },

  async fetchPayment(paymentId) {
    return getClient().payments.fetch(paymentId);
  },

  async fetchOrderPayments(orderId) {
    return getClient().orders.fetchPayments(orderId);
  },
};
