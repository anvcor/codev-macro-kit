// tor — AUT 结束后可选跑一次 TOR 灵敏度列表（用镜头里现有的公差表），E11 原样
export default {
  id: 'tor',
  title: '优化后跑 TOR（可选）',
  summary: '^do_tor = 1 时 AUT 结束后跑 TOR；SNS；PDD UNI。用镜头里已有的公差表和补偿器。',
  category: 'post',
  version: '1.0.0',
  defaultOn: true,
  params: [
    { key: 'doTor', label: '默认就跑 TOR', type: 'bool', default: false, help: '关 = 宏里写 ^do_tor == 0，需要时在宏里改成 1。' },
  ],
  describe(p) {
    return `优化后 TOR：^do_tor = ${p.doTor ? 1 : 0}（1 = 跑）`;
  },
  emit(p) {
    return {
      decl: ['LCL NUM ^do_tor'],
      settings: [
        '! 1 = AUT 结束后跑一次 TOR 灵敏度列表（用镜头里现有的公差表），0 = 不跑',
        `^do_tor == ${p.doTor ? 1 : 0}`,
      ],
      post: ['IF ^do_tor = 1', '   TOR', '   SNS', '   PDD UNI', '   GO', 'END IF'],
    };
  },
};
