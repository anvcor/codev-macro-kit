// lens — 项目镜头参数：目标 CODE V 版本、优化组态；最大视场号和参考波长号由宏自动读取
export default {
  id: 'lens',
  title: '镜头与 CODE V 版本',
  summary: '最大视场号 ^FMAX、参考波长号 ^WREF 在宏开头从镜头自动读取，约束里不再写死 F10 / W3。',
  category: 'project',
  version: '1.0.0',
  alwaysOn: true,
  params: [
    {
      key: 'cv', label: '目标 CODE V 版本', type: 'select', default: '2026',
      options: [
        { value: '2026', label: 'CODE V 2026' },
        { value: '11.5', label: 'CODE V 11.5（不用 SNA 约束、IND…ABS、DOR、GDP）' },
      ],
      help: '选 11.5 时，只有 2026 才支持的写法会被关掉或报错提示。',
    },
    {
      key: 'zoom', label: '优化用的组态号', type: 'number', default: 1, step: 1, min: 1,
      help: '一般是 INF = Z1。约束里的 Z1 都由它生成。',
    },
  ],
  emit(p, ctx) {
    return {
      decl: ['GBL NUM ^FMAX ^WREF'],
      settings: [
        '! 最大视场号、参考波长号：从镜头读取（约束里写 F^FMAX、W^WREF）',
        '^FMAX == (NUM F)',
        '^WREF == (REF)',
      ],
    };
  },
};
