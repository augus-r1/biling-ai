const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const JWT_SECRET = process.env.JWT_SECRET || 'biling-ai-secret-change-this';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const XUNHU_APPSECRET = process.env.XUNHU_APPSECRET;
  if (!XUNHU_APPSECRET) {
    return res.status(200).send('success');
  }

  const body = req.body;
  const { hash, status, trade_order_id, total_fee, plugins } = body;

  if (!hash || !status) {
    return res.status(400).send('invalid');
  }

  const params = { ...body };
  delete params.hash;
  const signStr = Object.keys(params)
    .sort()
    .map(k => `${k}=${params[k]}`)
    .join('&') + XUNHU_APPSECRET;
  const expectedHash = crypto.createHash('md5').update(signStr).digest('hex');

  if (hash !== expectedHash) {
    console.error('Payment callback signature mismatch');
    return res.status(400).send('invalid signature');
  }

  if (status === 'OD') {
    const planMap = {
      '1990': 'basic',
      '4990': 'pro',
      '9900': 'ultimate'
    };

    const plan = planMap[total_fee] || 'basic';
    console.log(`Payment success: order=${trade_order_id}, amount=${total_fee}, plan=${plan}`);

    return res.status(200).send('success');
  }

  res.status(200).send('success');
}
