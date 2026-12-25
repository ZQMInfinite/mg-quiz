(function () {
  'use strict';
  // Only topic labels and references to existing questions are stored here.
  var entries = [
    {"id":"congress-6","categories":["congress","documents"],"title":"党的六大与政治决议案","questions":[90]},
    {"id":"congress-7","categories":["congress"],"title":"党的七大","questions":[75,99,143]},
    {"id":"congress-8","categories":["congress"],"title":"党的八大","questions":[20,88,93,180]},
    {"id":"congress-12","categories":["congress","speech"],"title":"党的十二大与邓小平开幕词","questions":[207,365,710,542,690]},
    {"id":"congress-13","categories":["congress","speech"],"title":"党的十三大","questions":[35,39,131,156,170,409,424,542,690]},
    {"id":"congress-14","categories":["congress","speech"],"title":"党的十四大","questions":[121,222]},
    {"id":"congress-15","categories":["congress","speech"],"title":"党的十五大","questions":[24,104,223,247,256,391,456,759]},
    {"id":"congress-16","categories":["congress","speech"],"title":"党的十六大","questions":[8,175,240,416,518,563,649]},
    {"id":"congress-17","categories":["congress"],"title":"党的十七大","questions":[182,251,674]},
    {"id":"congress-18","categories":["congress"],"title":"党的十八大","questions":[146,155]},
    {"id":"congress-19","categories":["congress"],"title":"党的十九大","questions":[190,277,624]},
    {"id":"new-era-background","categories":["congress"],"title":"十八大以来：题干常用背景概括","questions":[111,432,484,531,554]},
    {"id":"plenum-6-6","categories":["plenum","speech"],"title":"六届六中全会","questions":[70,283]},
    {"id":"plenum-6-7","categories":["plenum","documents"],"title":"1945年《关于若干历史问题的决议》","questions":[695]},
    {"id":"plenum-11-3","categories":["plenum"],"title":"十一届三中全会","questions":[284,370,529,710]},
    {"id":"plenum-11-6","categories":["plenum","documents"],"title":"十一届六中全会与1981年历史决议","questions":[96,209]},
    {"id":"plenum-12-6","categories":["plenum","documents"],"title":"十二届六中全会","questions":[80,404]},
    {"id":"plenum-14-3","categories":["plenum","documents"],"title":"十四届三中全会","questions":[162,186]},
    {"id":"plenum-16-3","categories":["plenum","documents"],"title":"十六届三中全会","questions":[275]},
    {"id":"conference-87","categories":["conference"],"title":"八七会议","questions":[72,302]},
    {"id":"conference-zunyi","categories":["conference"],"title":"遵义会议","questions":[63,273]},
    {"id":"conference-1953","categories":["conference"],"title":"中央政治局会议与过渡时期总路线","questions":[779]},
    {"id":"conference-soviet20","categories":["conference"],"title":"苏共二十大与波匈事件","questions":[42,408]},
    {"id":"conference-npc1","categories":["conference","speech"],"title":"一届全国人大一次会议：四化的早期构想","questions":[468]},
    {"id":"conference-npc3","categories":["conference","speech"],"title":"三届全国人大一次会议：四化与两步走","questions":[144,487]},
    {"id":"conference-2004","categories":["conference","speech"],"title":"中央人口资源环境座谈会","questions":[492]},
    {"id":"conference-2008","categories":["conference","speech"],"title":"中央经济工作会议中的科学发展观考点","questions":[243]},
    {"id":"works-early","categories":["works"],"title":"《中国社会各阶级的分析》《湖南农民运动考察报告》","questions":[389]},
    {"id":"works-red-power","categories":["works"],"title":"《中国的红色政权为什么能够存在？》《井冈山的斗争》","questions":[333,316]},
    {"id":"works-gutian","categories":["works","documents"],"title":"《关于纠正党内的错误思想》","questions":[58]},
    {"id":"works-spark","categories":["works"],"title":"《星星之火，可以燎原》","questions":[105,307,333]},
    {"id":"works-book-worship","categories":["works"],"title":"《反对本本主义》","questions":[145,265,315,333,231]},
    {"id":"works-stages","categories":["works"],"title":"毛泽东思想：初步形成与趋于成熟的著作分组","questions":[231,307,316,333]},
    {"id":"works-war-strategy","categories":["works","speech"],"title":"《战争和战略问题》","questions":[283,455]},
    {"id":"works-protracted-war","categories":["works","speech"],"title":"《论持久战》","questions":[293]},
    {"id":"works-three-weapons","categories":["works"],"title":"《〈共产党人〉发刊词》","questions":[621]},
    {"id":"works-chinese-revolution","categories":["works"],"title":"《中国革命和中国共产党》","questions":[560]},
    {"id":"works-new-democracy","categories":["works"],"title":"《新民主主义论》","questions":[560,621,231,307]},
    {"id":"works-coalition","categories":["works","speech"],"title":"《论联合政府》","questions":[143,331,536]},
    {"id":"works-revolution-through","categories":["works"],"title":"《将革命进行到底》","questions":[47]},
    {"id":"works-ten-relations","categories":["works","speech"],"title":"《论十大关系》","questions":[89,135,149,229,236,246,390,625,740,761]},
    {"id":"works-contradictions","categories":["works","speech"],"title":"《关于正确处理人民内部矛盾的问题》","questions":[100,390,460,740,761]},
    {"id":"works-manifesto","categories":["works"],"title":"《共产党宣言》中的改造生产关系与发展生产力","questions":[598]},
    {"id":"speech-jinsui","categories":["speech"],"title":"《在晋绥干部会议上的讲话》","questions":[1,470]},
    {"id":"speech-party-constitution","categories":["speech"],"title":"刘少奇《关于修改党章的报告》","questions":[143]},
    {"id":"speech-south","categories":["speech"],"title":"邓小平南方谈话","questions":[45,140,348]},
    {"id":"speech-three-represents","categories":["speech"],"title":"江泽民广东考察与“三个代表”","questions":[780,416,175]},
    {"id":"speech-soviet-textbook","categories":["speech","works"],"title":"毛泽东读苏联《政治经济学教科书》的谈话","questions":[414]},
    {"id":"document-1954","categories":["documents"],"title":"1954年《中华人民共和国宪法》","questions":[6,694]},
    {"id":"document-taiwan","categories":["documents","conference"],"title":"《告台湾同胞书》","questions":[602]},
    {"id":"document-rule-of-law","categories":["documents","conference"],"title":"依法治国：十五大报告到1999年宪法修正案","questions":[104,456]},
    {"id":"document-2018","categories":["documents","conference"],"title":"2018年宪法修正案","questions":[330]}
  ];

function select(filter, questionById) {
  filter = filter || {};
  questionById = questionById || {};
  var words = String(filter.keyword || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(function (entry) {
    return !filter.category || filter.category === 'all' || entry.categories.indexOf(filter.category) >= 0;
  }).map(function (entry) {
    var questions = entry.questions.filter(function (id) {
      var q = questionById[id];
      if (!q) return false;
      var text = [entry.title, q.q].concat(q.o || []).join(' ').toLowerCase();
      return words.every(function (word) { return text.indexOf(word) >= 0; });
    });
    return { id: entry.id, categories: entry.categories.slice(), title: entry.title, questions: questions };
  }).filter(function (entry) { return entry.questions.length > 0; });
}
  var notes = { scope: 'related-questions-only', entries: entries, select: select };
  if (typeof module === 'object' && module.exports) module.exports = notes;
  else window.MGSpecialNotes = notes;
})();
