const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'biling-ai-secret-change-this';

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: '只允许 POST 请求' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: '请先登录' });
  }

  try {
    const user = jwt.verify(authHeader.slice(7), JWT_SECRET);
    const { type } = req.body;

    const plans = {
      basic: { price: 19.9, name: '基础版', dailyLimit: 30, period: '月' },
      pro: { price: 49.9, name: '专业版', dailyLimit: 100, period: '月' },
      ultimate: { price: 99, name: '旗舰版', dailyLimit: 9999, period: '月' }
    };

    const plan = plans[type];
    if (!plan) {
      return res.status(400).json({ error: '无效的套餐类型' });
    }

    const XUNHU_APPID = process.env.XUNHU_APPID;
    const XUNHU_APPSECRET = process.env.XUNHU_APPSECRET;

    if (!XUNHU_APPID || !XUNHU_APPSECRET) {
      return res.status(200).json({
        needPayment: true,
        message: '支付功能正在配置中，请联系客服完成支付',
        plan: plan,
        contact: '请添加客服微信完成支付'
      });
    }

    const orderId = `BL${Date.now()}${Math.random().toString(36).slice(2, 8)}`;

    const params = {
      version: '1.1',
      appid: XUNHU_APPID,
      trade_order_id: orderId,
      total_fee: (plan.price * 100).toFixed(0),
      title: `笔灵AI - ${plan.name}（${plan.period}）`,
      time: Math.floor(Date.now() / 1000).toString(),
      notify_url: `${process.env.SITE_URL || 'https://your-domain.com'}/api/pay-callback`,
      return_url: `${process.env.SITE_URL || 'https://your-domain.com'}/?payment=success`,
      nonce_str: Math.random().toString(36).slice(2, 15)
    };

    res.status(200).json({
      needPayment: true,
      orderId: orderId,
      plan: plan,
      message: '支付功能已就绪'
    });

  } catch (e) {
    return res.status(401).json({ error: 'Token 已过期，请重新登录' });
  }
}
