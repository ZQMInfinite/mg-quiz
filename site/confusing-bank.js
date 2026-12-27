(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MGConfusing = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Question numbers refer to the existing offline source. Each comparison keeps
  // its supporting question and original answer so changes cannot silently drift.
  var groups = [
    {
      id: 'economic-nature', title: '经济性质辨析',
      description: '集中练习“社会主义萌芽性质、半社会主义性质、社会主义性质、资本主义性质”这组相近选项。',
      questions: [41, 194, 263, 264, 308, 326],
      points: [
        { label: '农业互助组', text: '具有社会主义萌芽性质。', sources: [[308, 'A']] },
        { label: '初级农业生产合作社', text: '具有半社会主义性质。', sources: [[194, 'B']] },
        { label: '高级农业生产合作社', text: '具有社会主义性质。', sources: [[264, 'C']] },
        { label: '手工业供销小组', text: '具有社会主义萌芽性质。', sources: [[326, 'A']] },
        { label: '手工业供销合作社', text: '具有半社会主义性质。', sources: [[263, 'B']] },
        { label: '手工业生产合作社', text: '具有社会主义性质。', sources: [[41, 'C']] }
      ]
    },
    {
      id: 'mao-development', title: '毛泽东思想的形成、成熟与发展',
      description: '对照“开始萌芽、初步形成、趋于成熟、丰富和发展”的标志、时期和相关著作，注意“不属于”的问法。',
      questions: [34, 97, 196, 231, 245, 254, 255, 268, 282, 307, 316, 333, 381, 754],
      points: [
        { label: '开始萌芽的标志', text: '新民主主义革命基本思想的提出。', sources: [[254, 'A']] },
        { label: '初步形成的标志', text: '农村包围城市、武装夺取政权思想的提出并深入阐述。', sources: [[97, 'B']] },
        { label: '趋于成熟的标志', text: '系统阐述新民主主义革命理论。', sources: [[34, 'C'], [754, 'A']] },
        { label: '趋于成熟的时期', text: '土地革命战争后期和抗日战争时期。题库另有只列“抗日战争时期”的选项，应结合该题选项作答。', sources: [[255, 'B'], [196, 'C'], [245, 'C']] },
        { label: '丰富和发展的标志', text: '形成社会主义革命和社会主义建设的重要思想。', sources: [[282, 'D']] },
        { label: '继续发展的时期与内容', text: '解放战争时期和新中国成立以后继续发展，内容包括人民民主专政、社会主义改造、正确处理人民内部矛盾，以及马克思主义基本原理同中国实际的“第二次结合”。', sources: [[381, 'ABCD'], [268, 'C']] },
        { label: '初步形成阶段的著作', text: '《中国的红色政权为什么能够存在》《井冈山的斗争》《星星之火，可以燎原》《反对本本主义》。', sources: [[333, 'ABCD'], [316, 'D']] },
        { label: '成熟阶段的著作辨析', text: '《实践论》《矛盾论》《〈共产党人〉发刊词》《中国革命和中国共产党》《新民主主义论》《论联合政府》属于成熟阶段。《反对本本主义》《星星之火，可以燎原》归入初步形成阶段。', sources: [[231, 'B'], [307, 'A'], [316, 'D'], [333, 'ABCD']] }
      ]
    },
    {
      id: 'new-democratic-economy', title: '新民主主义社会的经济成分',
      description: '区分主要三种与五种经济成分，以及向社会主义国营经济、集体经济过渡的不同形式。',
      questions: [21, 68, 166, 285, 298, 375, 499, 510, 523, 654],
      points: [
        { label: '五种经济成分', text: '社会主义性质的国营经济、半社会主义性质的合作社经济、农民和手工业者的个体经济、私人资本主义经济、国家资本主义经济。不能把“主要三种”理解成只有三种。', sources: [[21, 'D'], [510, 'ACD'], [654, 'B']] },
        { label: '主要三种经济成分', text: '社会主义经济、个体经济和资本主义经济。合作社经济与国家资本主义经济是过渡形式。', sources: [[68, 'D'], [523, 'ABC'], [375, 'BC']] },
        { label: '社会主义性质的经济', text: '社会主义国营经济。', sources: [[285, 'A']] },
        { label: '向社会主义集体经济过渡', text: '合作社经济。', sources: [[298, 'B']] },
        { label: '向社会主义国营经济过渡', text: '国家资本主义经济。', sources: [[166, 'D']] },
        { label: '两种过渡性经济', text: '合作社经济与国家资本主义经济，都属于向社会主义经济过渡的形式。', sources: [[375, 'BC']] },
        { label: '不属于这五种的干扰项', text: '封建地主经济、官僚资本主义经济、买办经济。', sources: [[21, 'D'], [510, 'ACD'], [68, 'D']] },
        { label: '基本矛盾的集中表现', text: '工人阶级和资产阶级的矛盾，以及社会主义和资本主义两条道路的矛盾。', sources: [[499, 'AD']] }
      ]
    },
    {
      id: 'revolution-nature', title: '新民主主义革命的性质与前途',
      description: '将革命起点、领导权、革命性质、革命前途和两步走的关系放在一起辨析。',
      questions: [139, 279, 565, 599, 627, 651, 666, 731, 776],
      points: [
        { label: '进入新民主主义革命阶段', text: '以五四运动为标志，无产阶级开始作为独立的政治力量登上历史舞台。', sources: [[139, 'D']] },
        { label: '革命的性质', text: '新式的、特殊的资产阶级民主主义革命。属于世界无产阶级社会主义革命的一部分，不等于自身具有社会主义革命性质。', sources: [[279, 'C'], [599, 'B']] },
        { label: '革命的前途', text: '社会主义。不要将建立人民共和国等具体政治目标直接等同于革命前途。', sources: [[565, 'B']] },
        { label: '中国革命两步走', text: '先完成反帝反封建的新民主主义革命，再完成社会主义革命，两个过程性质不同而又相互联系。', sources: [[651, 'A'], [627, 'B']] },
        { label: '两种革命的关系', text: '民主主义革命是社会主义革命的必要准备，社会主义革命是民主主义革命的必然趋势。', sources: [[627, 'B']] },
        { label: '中心问题与核心问题', text: '无产阶级领导权是中国革命的中心问题，也是新民主主义革命理论的核心问题。', sources: [[666, 'A']] },
        { label: '总路线中的反对对象', text: '帝国主义、封建主义和官僚资本主义。题干省略“官僚”而写成反对资本主义，表述错误。', sources: [[776, 'B']] }
      ]
    },
    {
      id: 'revolution-forces', title: '革命对象、动力、主力军与领导力量',
      description: '重点区分帝国主义、官僚资产阶级、民族资产阶级、无产阶级和农民在革命中的不同地位。',
      questions: [94, 150, 169, 220, 352, 427, 440, 503, 547, 647, 666, 709, 713, 729, 776],
      points: [
        { label: '革命对象', text: '帝国主义、封建主义和官僚资本主义。不能扩大为一切剥削阶级或所有资本主义。', sources: [[503, 'ABC'], [647, 'B'], [776, 'B']] },
        { label: '首要对象', text: '帝国主义。', sources: [[169, 'A']] },
        { label: '领导力量与最基本动力', text: '无产阶级。注意同“主力军”区分。', sources: [[220, 'C'], [94, 'A']] },
        { label: '主力军', text: '农民。农民问题是中国革命的基本问题。', sources: [[352, 'ABCD']] },
        { label: '革命动力包括', text: '无产阶级、农民阶级、城市小资产阶级和民族资产阶级。', sources: [[547, 'ABCD']] },
        { label: '民族资产阶级', text: '是革命动力之一，具有两面性，对它实行又联合又斗争的方针。不能将整个资产阶级始终视为革命对象。', sources: [[150, 'A'], [547, 'ABCD'], [709, 'B']] },
        { label: '民族革命与民主革命', text: '对外推翻帝国主义压迫是民族革命，对内推翻封建地主压迫是民主革命。', sources: [[440, 'ACD'], [713, 'B']] }
      ]
    },
    {
      id: 'three-concepts', title: '三大法宝、活的灵魂与三大作风',
      description: '同样是三个方面，但内容和出处不同，特别注意“独立自主”与“统一战线”不要串组。',
      questions: [3, 96, 114, 130, 145, 172, 232, 262, 331, 428, 473, 536, 621, 741],
      points: [
        { label: '三大法宝', text: '统一战线、武装斗争、党的建设。', sources: [[3, 'D'], [428, 'ABCD']] },
        { label: '活的灵魂', text: '实事求是、群众路线、独立自主。“统一战线”属于三大法宝，“独立自主”属于活的灵魂。', sources: [[473, 'ABC'], [232, 'D'], [741, 'B']] },
        { label: '三大优良作风', text: '理论联系实际、密切联系群众、批评和自我批评。', sources: [[536, 'ABD']] },
        { label: '三大作风的概括出处', text: '《论联合政府》。', sources: [[331, 'B'], [536, 'ABD']] },
        { label: '活的灵魂基本因子的著作', text: '《反对本本主义》包含了三个方面的基本因子。', sources: [[145, 'B']] },
        { label: '英勇战士的比喻', text: '党的建设。统一战线和武装斗争是两个武器，党的组织是掌握这两个武器的英勇战士。', sources: [[172, 'D'], [428, 'ABCD']] },
        { label: '实事求是中的“是”', text: '客观事物的内部联系。', sources: [[114, 'D']] },
        { label: '人民创造历史的表述', text: '体现群众路线。', sources: [[130, 'C']] }
      ]
    },
    {
      id: 'transformation-steps', title: '三大改造的步骤与过渡形式',
      description: '对照农业、手工业两条合作化路线，以及资本主义工商业改造中的初级形式、公私合营和和平赎买。',
      questions: [27, 50, 57, 113, 494, 519, 540, 574, 596, 603, 604, 610, 715, 749, 764],
      points: [
        { label: '农业合作化步骤', text: '互助组 → 初级农业生产合作社 → 高级农业生产合作社。', sources: [[27, 'A'], [519, 'ACD']] },
        { label: '手工业合作化步骤', text: '手工业供销小组 → 手工业供销合作社 → 手工业生产合作社。', sources: [[113, 'A'], [494, 'BCD'], [715, 'A']] },
        { label: '农业高级社的特点', text: '主要生产资料归集体所有，取消土地报酬，实行按劳分配。', sources: [[603, 'A']] },
        { label: '工商业改造的最初形式', text: '委托加工、计划订货、统购包销等。定股定息不属于最初形式。', sources: [[57, 'A']] },
        { label: '国家资本主义初级形式', text: '国家在企业外部同私营企业合作，包括加工订货、经销代销等。“在企业内部合作”不能用来概括初级形式。', sources: [[610, 'B'], [604, 'B']] },
        { label: '全行业公私合营后', text: '企业成为社会主义国营性质的企业。', sources: [[50, 'C']] },
        { label: '一化三改', text: '一化是社会主义工业化，三改是对个体农业、手工业和资本主义工商业的社会主义改造。', sources: [[764, 'A']] }
      ]
    },
    {
      id: 'three-represents', title: '三个代表的核心观点与贯彻要求',
      description: '区分“三个代表”具体代表什么，以及贯彻时的关键、核心、本质。',
      questions: [221, 225, 227, 450, 728],
      points: [
        { label: '三个核心观点', text: '代表中国先进生产力的发展要求，代表中国先进文化的前进方向，代表中国最广大人民的根本利益。', sources: [[450, 'ACD']] },
        { label: '贯彻的关键', text: '坚持与时俱进。', sources: [[225, 'C'], [227, 'D']] },
        { label: '贯彻的核心', text: '坚持党的先进性。', sources: [[225, 'C']] },
        { label: '贯彻的本质', text: '坚持执政为民。题库另一问法将本质表述为“立党为公、执政为民”。', sources: [[225, 'C'], [221, 'C']] },
        { label: '主题辨析', text: '贯穿中国特色社会主义主题，不能将其主题缩小为只建设中国特色社会主义经济。', sources: [[728, 'B']] }
      ]
    },
    {
      id: 'scientific-development', title: '科学发展观的四个定位',
      description: '把第一要义、核心立场、基本要求、根本方法逐一对应，并练习不同题干和判断题的变换。',
      questions: [52, 103, 168, 239, 243, 319, 359, 492, 569, 738],
      points: [
        { label: '第一要义', text: '发展。将第一要义写成“以人为本”的判断题是错误的。', sources: [[168, 'D'], [243, 'A'], [738, 'B']] },
        { label: '核心立场', text: '以人为本。', sources: [[52, 'C']] },
        { label: '基本要求', text: '全面协调可持续。', sources: [[319, 'B']] },
        { label: '根本方法', text: '统筹兼顾，体现唯物辩证法在发展问题上的科学应用。', sources: [[239, 'C'], [569, 'A'], [103, 'C']] },
        { label: '协调发展的表述', text: '发展要有协调性、均衡性，各方面和各环节相互适应、相互促进。', sources: [[359, 'AD']] }
      ]
    },
    {
      id: 'basic-line', title: '基本路线各项内容的定位',
      description: '对照经济建设、四项基本原则、改革开放，以及领导和依靠力量、根本立足点。',
      questions: [39, 49, 123, 247, 251, 281, 322, 332, 409, 424],
      points: [
        { label: '简明概括', text: '一个中心、两个基本点。', sources: [[39, 'C'], [409, 'AC']] },
        { label: '根本任务', text: '以经济建设为中心，回答社会主义根本任务问题。', sources: [[123, 'A']] },
        { label: '政治保证', text: '坚持四项基本原则。', sources: [[281, 'B']] },
        { label: '发展动力和外部条件', text: '坚持改革开放，也是强国之路。', sources: [[322, 'C'], [409, 'AC']] },
        { label: '领导力量和依靠力量', text: '领导和团结全国各族人民。', sources: [[332, 'C'], [424, 'ABD']] },
        { label: '根本立足点', text: '自力更生、艰苦创业。', sources: [[49, 'D']] },
        { label: '易混会议', text: '十三大系统阐述基本路线，十五大确立社会主义初级阶段基本纲领，十七大把“和谐”写入基本路线。', sources: [[39, 'C'], [247, 'C'], [251, 'A']] }
      ]
    },
    {
      id: 'socialist-essence', title: '社会主义本质与根本任务',
      description: '区分社会主义本质的完整表述、根本任务和最终目标，注意将发展生产力偷换成其他概念的题目。',
      questions: [110, 348, 419, 453, 463, 555, 594, 635],
      points: [
        { label: '社会主义本质的完整表述', text: '解放生产力、发展生产力，消灭剥削、消除两极分化，最终达到共同富裕。', sources: [[419, 'ABD'], [555, 'ABD']] },
        { label: '根本任务', text: '解放和发展生产力。不能偷换成“发展社会主义市场经济”。', sources: [[110, 'A'], [635, 'B']] },
        { label: '最终达到的目标', text: '共同富裕。题库“社会主义本质”多选题不把“实现共产主义社会”作为该表述的选项。', sources: [[419, 'ABD'], [555, 'ABD']] },
        { label: '概括涉及的两个方面', text: '既包括生产力问题，也包括生产关系问题。', sources: [[348, 'ABCD'], [463, 'ACD']] },
        { label: '总结性概括的时间', text: '1992 年初南方谈话。', sources: [[348, 'ABCD']] }
      ]
    }
  ];
  function groupById(id) {
    return groups.find(function (group) { return group.id === id; }) || null;
  }
  function bankKey(id) {
    return groupById(id) ? 'confusing:v1:' + id : null;
  }
  function fromBank(key) {
    if (typeof key !== 'string' || key.indexOf('confusing:v1:') !== 0) return null;
    return groupById(key.slice(13));
  }
  function resolveGroup(id, questions) {
    var group = groupById(id);
    if (!group) return null;
    var bySource = new Map();
    questions.forEach(function (question, qid) { bySource.set(String(question.sourceId), { question: question, qid: qid }); });
    var ids = group.questions.map(function (source) { var row = bySource.get('offline:' + source); return row && row.qid; })
      .filter(function (qid) { return Number.isInteger(qid); });
    var points = group.points.filter(function (point) {
      return point.sources.every(function (source) {
        var row = bySource.get('offline:' + source[0]);
        return row && row.question.a === source[1];
      });
    });
    return { id: group.id, title: group.title, description: group.description, qids: Array.from(new Set(ids)), points: points };
  }
  return { groups: groups, groupById: groupById, bankKey: bankKey, fromBank: fromBank, resolveGroup: resolveGroup };
});
