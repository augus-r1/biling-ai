const jwt = require('jsonwebtoken');

const PLANS = {
  free: { dailyLimit: 3, name: '免费版' },
  basic: { dailyLimit: 30, name: '基础版' },
  pro: { dailyLimit: 100, name: '专业版' },
  ultimate: { dailyLimit: 9999, name: '旗舰版' }
};

const JWT_SECRET = process.env.JWT_SECRET || 'biling-ai-secret-change-this';

function verifyToken(authHeader) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  try {
    return jwt.verify(authHeader.slice(7), JWT_SECRET);
  } catch (e) {
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: '只允许 POST 请求' });
  }

  const user = verifyToken(req.headers.authorization);
  if (!user) {
    return res.status(401).json({ error: '请先登录', code: 'NOT_LOGGED_IN' });
  }

  const plan = PLANS[user.plan] || PLANS.free;
  const today = new Date().toISOString().slice(0, 10);
  const tokenDate = user.date || today;

  if (tokenDate === today && user.usedToday >= plan.dailyLimit) {
    return res.status(429).json({
      error: `今日免费次数已用完（${plan.dailyLimit}次），请明天再来或升级套餐`,
      code: 'LIMIT_EXCEEDED',
      plan: user.plan,
      limit: plan.dailyLimit,
      used: user.usedToday
    });
  }

  const { messages, scene } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: '缺少 messages 参数' });
  }

  const scenePrompts = {
    xiaohongshu: `你是一位资深小红书内容创作者，擅长写高赞笔记。
写作要求：
1. 标题要吸引眼球，使用emoji
2. 正文分段清晰，每段2-3句
3. 适当使用emoji和分隔线
4. 结尾要有互动引导（提问/投票）
5. 加上相关话题标签
6. 语气自然，像朋友在分享
7. 总字数控制在要求范围内`,
    gongwen: `你是一位经验丰富的公文写手，精通各类公文格式。
写作要求：
1. 严格遵循公文格式规范
2. 用词正式、准确、简练
3. 逻辑清晰，层次分明
4. 使用标准公文用语和表述`,
    dianshang: `你是一位顶尖电商文案策划，擅长写高转化率的商品详情页。
写作要求：
1. 开头用痛点/场景切入，引发共鸣
2. 提炼3-5个核心卖点，每个卖点用"场景+利益"的句式
3. 使用数字和具体数据增强说服力
4. 加入信任背书
5. 结尾有明确的行动号召`,
    jianli: `你是一位专业的简历优化顾问。
写作要求：
1. 用"动词+成果+数据"的STAR法则描述经历
2. 突出量化成果
3. 用词专业但不过度堆砌
4. 针对目标岗位定制关键词
5. 每条经历控制在2行以内`,
    ziyou: `你是一位专业的求职信写手。
写作要求：
1. 开头明确应聘岗位和获取渠道
2. 用具体经历证明你适合这个岗位
3. 展示你对公司的了解和热情
4. 语气自信但不傲慢
5. 控制在300-500字`,
    weixin: `你是一位资深公众号运营，擅长写高阅读量的推文。
写作要求：
1. 标题要有悬念或冲突感
2. 开头用故事/现象/数据切入
3. 每个观点用小标题+案例支撑
4. 段落简短，适合手机阅读
5. 结尾有金句升华+互动引导`
  };

  const systemPrompt = scenePrompts[scene] || scenePrompts.xiaohongshu;
  const fullMessages = [
    { role: 'system', content: systemPrompt },
    ...messages
  ];

  const API_BASE = process.env.API_BASE_URL || 'https://api.deepseek.com/v1';
  const API_KEY = process.env.API_KEY;

  if (!API_KEY) {
    return res.status(500).json({ error: '服务端 API Key 未配置' });
  }

  try {
    const response = await fetch(`${API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${API_KEY}`
      },
      body: JSON.stringify({
        model: process.env.MODEL_NAME || 'deepseek-chat',
        messages: fullMessages,
        temperature: 0.8,
        max_tokens: 2000
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('AI API error:', response.status, errText);
      return res.status(502).json({ error: 'AI 服务暂时不可用，请稍后重试', code: 'AI_ERROR' });
    }

    const data = await response.json();
    const content = data.choices[0].message.content;

    const newUsedToday = (tokenDate === today ? user.usedToday : 0) + 1;
    const newToken = jwt.sign(
      {
        id: user.id,
        plan: user.plan,
        usedToday: newUsedToday,
        date: today
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(200).json({
      content,
      token: newToken,
      usage: {
        used: newUsedToday,
        limit: plan.dailyLimit,
        plan: user.plan,
        planName: plan.name
      }
    });

  } catch (error) {
    console.error('Generate error:', error);
    return res.status(500).json({ error: '生成失败，请稍后重试', code: 'SERVER_ERROR' });
  }
}
