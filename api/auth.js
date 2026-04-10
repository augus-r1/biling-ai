const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');

const JWT_SECRET = process.env.JWT_SECRET || 'biling-ai-secret-change-this';

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    return handleLogin(req, res);
  }
  if (req.method === 'GET') {
    return handleCheck(req, res);
  }
  res.status(405).json({ error: 'Method not allowed' });
};

async function handleLogin(req, res) {
  const { phone, code } = req.body;

  if (!phone || !code) {
    return res.status(400).json({ error: '请输入手机号和验证码' });
  }

  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: '验证码格式不正确' });
  }

  const userId = 'user_' + phone.replace(/\s/g, '');
  const plan = 'free';

  const token = jwt.sign(
    {
      id: userId,
      phone: phone,
      plan: plan,
      usedToday: 0,
      date: new Date().toISOString().slice(0, 10)
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

  res.status(200).json({
    token,
    user: {
      id: userId,
      phone: phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2'),
      plan: plan,
      planName: getPlanName(plan)
    }
  });
}

async function handleCheck(req, res) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '未登录', code: 'NOT_LOGGED_IN' });
  }

  try {
    const user = jwt.verify(authHeader.slice(7), JWT_SECRET);
    const today = new Date().toISOString().slice(0, 10);
    const usedToday = user.date === today ? user.usedToday : 0;

    res.status(200).json({
      user: {
        id: user.id,
        phone: user.phone ? user.phone.replace(/(\d{3})\d{4}(\d{4})/, '$1****$2') : '***',
        plan: user.plan,
        planName: getPlanName(user.plan),
        usedToday,
        dailyLimit: getPlanLimit(user.plan)
      }
    });
  } catch (e) {
    return res.status(401).json({ error: 'Token 已过期，请重新登录', code: 'TOKEN_EXPIRED' });
  }
}

function getPlanName(plan) {
  const names = { free: '免费版', basic: '基础版', pro: '专业版', ultimate: '旗舰版' };
  return names[plan] || '免费版';
}

function getPlanLimit(plan) {
  const limits = { free: 3, basic: 30, pro: 100, ultimate: 9999 };
  return limits[plan] || 3;
}
