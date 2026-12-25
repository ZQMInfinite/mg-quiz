(function () {
  'use strict';
  // One fact per distinct source question; named correct options are the default.
  // Explicitly curated judgment corrections retain the correct meeting and explain the false attribution.
  // Sources are [offline source question ID, correct option letter].
  var entries = [
  {
    "id": "congress-7",
    "title": "党的七大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "党的七大"
    ],
    "points": [
      {
        "text": "正式把毛泽东思想写入党章，并确立为党必须长期坚持的指导思想",
        "sources": [
          [
            75,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "congress-8",
    "title": "党的八大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "八大"
    ],
    "points": [
      {
        "text": "集中讨论了执政党的建设问题，一方面突出地提出加强党的建设，反对党内主观主义、宗派主义、官僚主义，批评脱离实际、脱离群众的思想作风；另一方面，根据苏联社会主义建设的经验教训，强调坚持民主集中制和集体领导制度",
        "sources": [
          [
            93,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "congress-12",
    "title": "党的十二大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "党的十二大",
      "十二大"
    ],
    "points": [
      {
        "text": "明确把对外开放作为基本国策；判断题把会议写成“党的十一届三中全会”，应判错误，正确会议是党的十二大",
        "sources": [
          [
            710,
            "B"
          ]
        ],
        "kind": "judgment-correction"
      }
    ]
  },
  {
    "id": "congress-13",
    "title": "党的十三大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "党的十三大"
    ],
    "points": [
      {
        "text": "系统阐述了社会主义初级阶段的科学内涵",
        "sources": [
          [
            170,
            "B"
          ]
        ]
      },
      {
        "text": "第一次对中国特色社会主义理论进行比较系统的概括，标志着邓小平理论轮廓的形成；判断题把会议写成“党的十二大”，应判错误，正确会议是党的十三大",
        "sources": [
          [
            690,
            "B"
          ]
        ],
        "kind": "judgment-correction"
      }
    ]
  },
  {
    "id": "congress-14",
    "title": "党的十四大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "十四大"
    ],
    "points": [
      {
        "text": "明确把建立社会主义市场经济体制作为我国经济体制改革的目标",
        "sources": [
          [
            121,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "congress-15",
    "title": "党的十五大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "党的十五大"
    ],
    "points": [
      {
        "text": "1997年正式提出“邓小平理论”这一概念，深刻阐述其历史地位和指导意义，进一步论述邓小平对这一理论的创立作出的独创性贡献",
        "sources": [
          [
            24,
            "B"
          ]
        ]
      },
      {
        "text": "确立了党在社会主义初级阶段的基本纲领",
        "sources": [
          [
            247,
            "C"
          ]
        ]
      },
      {
        "text": "郑重地把邓小平理论同马克思列宁主义、毛泽东思想一起，确立为党的指导思想并写入党章",
        "sources": [
          [
            256,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "congress-16",
    "title": "党的十六大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "党的十六大"
    ],
    "points": [
      {
        "text": "2002年11月，将“三个代表”重要思想同马克思列宁主义、毛泽东思想和邓小平理论一道，确立为党必须长期坚持的指导思想，并写入党章，实现党的指导思想的又一次与时俱进",
        "sources": [
          [
            8,
            "B"
          ]
        ]
      },
      {
        "text": "将“三个代表”重要思想写入党章；“三个代表”重要思想是党和国家必须长期坚持的指导思想",
        "sources": [
          [
            175,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "congress-17",
    "title": "党的十七大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "党的十七大"
    ],
    "points": [
      {
        "text": "把科学发展观写入党章，科学发展观进一步走向成熟",
        "sources": [
          [
            182,
            "B"
          ]
        ]
      },
      {
        "text": "把“和谐”与“富强、民主、文明”一起写入了基本路线",
        "sources": [
          [
            251,
            "A"
          ]
        ]
      }
    ]
  },
  {
    "id": "congress-18",
    "title": "党的十八大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "党的十八大"
    ],
    "points": [
      {
        "text": "科学发展观同马克思列宁主义、毛泽东思想、邓小平理论、“三个代表”重要思想一道，被确立为党必须长期坚持的指导思想",
        "sources": [
          [
            146,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "congress-19",
    "title": "党的十九大",
    "categories": [
      "congress"
    ],
    "optionNames": [
      "党的十九大"
    ],
    "points": [
      {
        "text": "提出“为把我国建设成为富强民主文明和谐美丽的社会主义现代化强国而奋斗”",
        "sources": [
          [
            190,
            "B"
          ]
        ]
      },
      {
        "text": "2017年，把习近平新时代中国特色社会主义思想确立为党必须长期坚持的指导思想，并庄严地写入党章，实现党的指导思想的与时俱进",
        "sources": [
          [
            277,
            "C"
          ]
        ]
      },
      {
        "text": "提出“为把我国建设成为富强民主文明和谐美丽的社会主义现代化强国而奋斗”；判断题把会议写成“党的十八大”，应判错误，正确会议是党的十九大",
        "sources": [
          [
            624,
            "B"
          ]
        ],
        "kind": "judgment-correction"
      }
    ]
  },
  {
    "id": "plenum-6-6",
    "title": "六届六中全会",
    "categories": [
      "plenum"
    ],
    "optionNames": [
      "中共六届六中全会"
    ],
    "points": [
      {
        "text": "1938年11月，毛泽东指出，共产党的任务不是经过长期合法斗争以进入起义和战争，也不是先占城市后取乡村，而是走相反的道路",
        "sources": [
          [
            283,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "plenum-12-6",
    "title": "十二届六中全会",
    "categories": [
      "plenum"
    ],
    "optionNames": [
      "十二届六中全会"
    ],
    "points": [
      {
        "text": "比较系统地阐述社会主义精神文明建设的指导思想、战略地位、根本任务和基本方针",
        "sources": [
          [
            80,
            "D"
          ]
        ]
      }
    ]
  },
  {
    "id": "conference-87",
    "title": "八七会议",
    "categories": [
      "conference"
    ],
    "optionNames": [
      "八七会议"
    ],
    "points": [
      {
        "text": "毛泽东提出“须知政权是由枪杆子中取得的”著名论断",
        "sources": [
          [
            72,
            "B"
          ]
        ]
      },
      {
        "text": "确定实行土地革命和武装起义的方针",
        "sources": [
          [
            302,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "conference-zunyi",
    "title": "遵义会议",
    "categories": [
      "conference"
    ],
    "optionNames": [
      "遵义会议"
    ],
    "points": [
      {
        "text": "逐步确立毛泽东在党中央和红军的领导地位，开始确立以毛泽东为主要代表的马克思主义正确路线在党中央的领导地位，开启党独立自主解决中国革命实际问题的新阶段",
        "sources": [
          [
            63,
            "B"
          ]
        ]
      },
      {
        "text": "开始确立以毛泽东为主要代表的马克思主义正确路线在党中央的领导地位，开始形成以毛泽东为核心的党的第一代中央领导集体，开启党独立自主解决中国革命实际问题的新阶段",
        "sources": [
          [
            273,
            "A"
          ]
        ]
      }
    ]
  },
  {
    "id": "conference-npc3",
    "title": "三届全国人大一次会议",
    "categories": [
      "conference"
    ],
    "optionNames": [
      "三届全国人大一次会议"
    ],
    "points": [
      {
        "text": "1964年底，周恩来在政府工作报告中正式宣布，把我国建设成为具有现代农业、现代工业、现代国防和现代科学技术的社会主义强国",
        "sources": [
          [
            144,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "conference-npc13",
    "title": "十三届全国人大一次会议",
    "categories": [
      "conference"
    ],
    "optionNames": [
      "十三届全国人大一次会议"
    ],
    "points": [
      {
        "text": "2018年通过宪法修正案，把习近平新时代中国特色社会主义思想载入宪法，实现国家指导思想的与时俱进",
        "sources": [
          [
            330,
            "A"
          ]
        ]
      }
    ]
  },
  {
    "id": "conference-soviet20",
    "title": "苏共二十大",
    "categories": [
      "conference"
    ],
    "optionNames": [
      "苏共二十大"
    ],
    "points": [
      {
        "text": "是我国社会主义改造完成以后、全党和全国工作重心由革命转向建设时，党认识和处理社会主义社会矛盾的背景之一",
        "sources": [
          [
            408,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-classes",
    "title": "《中国社会各阶级的分析》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《中国社会各阶级的分析》"
    ],
    "points": [
      {
        "text": "第一次国内革命战争时期，毛泽东提出的新民主主义革命基本思想的主要体现著作之一",
        "sources": [
          [
            389,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-hunan",
    "title": "《湖南农民运动考察报告》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《湖南农民运动考察报告》"
    ],
    "points": [
      {
        "text": "第一次国内革命战争时期，毛泽东提出的新民主主义革命基本思想的主要体现著作之一",
        "sources": [
          [
            389,
            "D"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-red-power",
    "title": "《中国的红色政权为什么能够存在》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《中国的红色政权为什么能够存在》"
    ],
    "points": [
      {
        "text": "标志着毛泽东思想初步形成的重要文章之一",
        "sources": [
          [
            333,
            "A"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-jinggang",
    "title": "《井冈山的斗争》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《井冈山的斗争》"
    ],
    "points": [
      {
        "text": "标志着毛泽东思想初步形成的重要文章之一",
        "sources": [
          [
            333,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-gutian",
    "title": "《关于纠正党内的错误思想》",
    "categories": [
      "works",
      "documents"
    ],
    "optionNames": [
      "《关于纠正党内的错误思想》"
    ],
    "points": [
      {
        "text": "1929年毛泽东撰写的建党建军纲领性文献，明确提出着重从思想上建党的原则",
        "sources": [
          [
            58,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-spark",
    "title": "《星星之火，可以燎原》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《星星之火，可以燎原》",
      "《星星之火可以燎原》"
    ],
    "points": [
      {
        "text": "1930年1月提出“以乡村为中心”的思想，初步形成“农村包围城市、武装夺取政权”理论",
        "sources": [
          [
            105,
            "A"
          ]
        ]
      },
      {
        "text": "标志着毛泽东思想初步形成的重要文章之一",
        "sources": [
          [
            333,
            "C"
          ]
        ]
      },
      {
        "text": "不属于毛泽东思想得到多方面展开而趋于成熟阶段的著作",
        "sources": [
          [
            307,
            "A"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-book-worship",
    "title": "《反对本本主义》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《反对本本主义》"
    ],
    "points": [
      {
        "text": "包含毛泽东思想活的灵魂三个方面的基本因子",
        "sources": [
          [
            145,
            "B"
          ]
        ]
      },
      {
        "text": "提出“中国革命斗争的胜利要靠中国同志了解中国情况”，是独立自主思想最初的明确表述",
        "sources": [
          [
            265,
            "A"
          ]
        ]
      },
      {
        "text": "提出“没有调查，没有发言权”的著名论断",
        "sources": [
          [
            315,
            "A"
          ]
        ]
      },
      {
        "text": "标志着毛泽东思想初步形成的重要文章之一",
        "sources": [
          [
            333,
            "D"
          ]
        ]
      },
      {
        "text": "不属于毛泽东思想成熟阶段的著作",
        "sources": [
          [
            231,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-contradiction",
    "title": "《矛盾论》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《矛盾论》"
    ],
    "points": [
      {
        "text": "不属于毛泽东思想初步形成时期的重要文章",
        "sources": [
          [
            316,
            "D"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-coalition",
    "title": "《论联合政府》",
    "categories": [
      "works",
      "speech"
    ],
    "optionNames": [
      "《论联合政府》"
    ],
    "points": [
      {
        "text": "毛泽东对党的三大作风进行系统概括的著作",
        "sources": [
          [
            331,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-revolution-through",
    "title": "《将革命进行到底》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《将革命进行到底》"
    ],
    "points": [
      {
        "text": "毛泽东第一次公开提出“人民民主专政”概念的著作",
        "sources": [
          [
            47,
            "D"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-ten-relations",
    "title": "《论十大关系》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《论十大关系》"
    ],
    "points": [
      {
        "text": "毛泽东明确提出以苏为鉴，独立自主地探索适合中国情况的社会主义建设道路",
        "sources": [
          [
            89,
            "A"
          ]
        ]
      },
      {
        "text": "标志着党探索中国社会主义建设道路的良好开端",
        "sources": [
          [
            149,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "works-internal-contradictions",
    "title": "《关于正确处理人民内部矛盾的问题》",
    "categories": [
      "works"
    ],
    "optionNames": [
      "《关于正确处理人民内部矛盾的问题》"
    ],
    "points": [
      {
        "text": "毛泽东明确提出走一条有别于苏联的中国工业化道路的著述",
        "sources": [
          [
            100,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "speech-party-constitution",
    "title": "《关于修改党章的报告》",
    "categories": [
      "speech"
    ],
    "optionNames": [
      "《关于修改党章的报告》"
    ],
    "points": [
      {
        "text": "1945年刘少奇在党的七大上代表党中央所作的报告，对马克思主义中国化从理论上作了进一步阐述，并指出毛泽东思想是“中国化的马克思主义”",
        "sources": [
          [
            143,
            "B"
          ]
        ]
      }
    ]
  },
  {
    "id": "speech-jinsui",
    "title": "《晋绥干部会议上的讲话》",
    "categories": [
      "speech"
    ],
    "optionNames": [
      "《晋绥干部会议上的讲话》"
    ],
    "points": [
      {
        "text": "1948年毛泽东在其中完整总结和概括新民主主义革命总路线的内容",
        "sources": [
          [
            1,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "speech-south",
    "title": "1992年南方谈话",
    "categories": [
      "speech"
    ],
    "optionNames": [
      "1992年南方谈话",
      "1992年初，邓小平在南方谈话中对社会主义本质作出了总结性的理论概括"
    ],
    "points": [
      {
        "text": "标志着邓小平社会主义市场经济理论的形成",
        "sources": [
          [
            45,
            "C"
          ]
        ]
      },
      {
        "text": "1992年初，邓小平在南方谈话中对社会主义本质作出了总结性的理论概括",
        "sources": [
          [
            348,
            "C"
          ]
        ]
      }
    ]
  },
  {
    "id": "document-constitution",
    "title": "《宪法》",
    "categories": [
      "documents"
    ],
    "optionNames": [
      "《宪法》"
    ],
    "points": [
      {
        "text": "新中国成立后制定，与一系列法律、规章制度共同从根本上保证人民当家作主的权利",
        "sources": [
          [
            6,
            "D"
          ]
        ]
      }
    ]
  },
  {
    "id": "document-history-resolution",
    "title": "《关于建国以来党的若干历史问题的决议》",
    "categories": [
      "documents"
    ],
    "optionNames": [
      "《中国共产党中央委员会关于建国以来党的若干历史问题的决议》"
    ],
    "points": [
      {
        "text": "指出毛泽东思想的活的灵魂，是贯串其各个组成部分的立场、观点和方法，包括实事求是、群众路线、独立自主三个基本方面",
        "sources": [
          [
            96,
            "D"
          ]
        ]
      },
      {
        "text": "总结新中国成立以后党在认识社会主义发展阶段问题上的经验教训",
        "sources": [
          [
            209,
            "A"
          ]
        ]
      }
    ]
  },
  {
    "id": "document-market",
    "title": "《中共中央关于完善社会主义市场经济体制若干问题的决定》",
    "categories": [
      "documents"
    ],
    "optionNames": [
      "《中共中央关于完善社会主义市场经济体制若干问题的决定》"
    ],
    "points": [
      {
        "text": "第一次提出科学发展观的党的文件",
        "sources": [
          [
            275,
            "B"
          ]
        ]
      }
    ]
  }
];
function supports(entry, point, questionById) {
  return point.sources.length > 0 && point.sources.every(function (source) {
    var q = questionById[source[0]];
    if (!q || q.a.indexOf(source[1]) < 0) return false;
    if (point.kind === 'judgment-correction') return q.s === 0 && source[1] === 'B';
    return q.s !== 0 && entry.optionNames.indexOf(q.o[source[1].charCodeAt(0) - 65]) >= 0;
  });
}
function select(filter, questionById) {
  filter = filter || {}; questionById = questionById || {};
  var words = String(filter.keyword || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(function (entry) {
    return !filter.category || filter.category === 'all' || entry.categories.indexOf(filter.category) >= 0;
  }).map(function (entry) {
    var points = entry.points.filter(function (point) { return supports(entry, point, questionById); }).map(function (point) {
      var copy = {text:point.text,sources:point.sources.map(function (source) { return source.slice(); })};
      if (point.kind) copy.kind = point.kind;
      return copy;
    });
    return {id:entry.id,title:entry.title,categories:entry.categories.slice(),points:points};
  }).filter(function (entry) {
    var text = [entry.title].concat(entry.points.map(function (point) { return point.text; })).join(' ').toLowerCase();
    return entry.points.length > 0 && words.every(function (word) { return text.indexOf(word) >= 0; });
  });
}
  var notes = {scope:'correct-option-facts',entries:entries,supports:supports,select:select};
  if (typeof module === 'object' && module.exports) module.exports = notes;
  else window.MGSpecialNotes = notes;
})();
