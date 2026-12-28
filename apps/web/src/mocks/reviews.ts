import type {
  CreateCommentRequest,
  GetCommentResponse,
  SearchSubject,
  SearchTeacher,
  SubjectInfo,
  TeacherReview,
  TeacherSummary,
  UpdateCommentRequest,
} from '@next/services';

export const subjectInfo = {
  subject: {
    _id: '5bf5fbdb436c414f35a8ef48',
    name: 'Aerodinâmica I',
    search: 'Aerodinamica I',
    updatedAt: '2018-11-22T00:44:12.263Z',
    createdAt: '2018-11-22T00:44:12.263Z',
    __v: 0,
    creditos: 4,
  },
  general: {
    cr_medio: 2.407155565941171,
    cr_professor: 2.0296296296296297,
    count: 405,
    amount: 405,
    numeric: 974.8980042061743,
    numericWeight: 822,
    distribution: [
      {
        conceito: 'D',
        cr_medio: 2.360373166132844,
        cr_professor: 1,
        count: 49,
        amount: 49,
        numeric: 115.65828514050936,
        numericWeight: 49,
        eadCount: 0,
      },
      {
        conceito: 'F',
        cr_medio: 2.0558825193260097,
        cr_professor: 0,
        count: 69,
        amount: 69,
        numeric: 141.85589383349466,
        numericWeight: 0,
        eadCount: 0,
      },
      {
        conceito: 'C',
        cr_medio: 2.6365305916693753,
        cr_professor: 2,
        count: 67,
        amount: 67,
        numeric: 176.64754964184814,
        numericWeight: 134,
        eadCount: 0,
      },
      {
        conceito: 'B',
        cr_medio: 3.005419733465605,
        cr_professor: 3,
        count: 37,
        amount: 37,
        numeric: 111.20053013822738,
        numericWeight: 111,
        eadCount: 0,
      },
      {
        conceito: 'O',
        cr_medio: 1.6150335103001014,
        cr_professor: 0,
        count: 51,
        amount: 51,
        numeric: 82.36670902530517,
        numericWeight: 0,
        eadCount: 0,
      },
      {
        conceito: 'A',
        cr_medio: 2.6300684577787092,
        cr_professor: 4,
        count: 132,
        amount: 132,
        numeric: 347.1690364267896,
        numericWeight: 528,
        eadCount: 0,
      },
    ],
  },
  specific: [
    {
      _id: {
        mainTeacher: null,
      },
      distribution: [
        {
          conceito: 'D',
          weight: 1,
          count: 1,
          eadCount: 0,
          cr_medio: 1.255980861244019,
          numeric: 1.255980861244019,
          numericWeight: 1,
          amount: 1,
        },
        {
          conceito: 'D',
          weight: 1,
          count: 1,
          eadCount: 0,
          cr_medio: 2.0692307692307694,
          numeric: 2.0692307692307694,
          numericWeight: 1,
          amount: 1,
        },
        {
          conceito: 'F',
          weight: 0,
          count: 3,
          eadCount: 0,
          cr_medio: 1.7962982929020666,
          numeric: 5.3888948787062,
          numericWeight: 0,
          amount: 3,
        },
        {
          conceito: 'C',
          weight: 2,
          count: 2,
          eadCount: 0,
          cr_medio: 1.7457752837977296,
          numeric: 3.4915505675954592,
          numericWeight: 4,
          amount: 2,
        },
        {
          conceito: 'B',
          weight: 3,
          count: 3,
          eadCount: 0,
          cr_medio: 2.370878500451671,
          numeric: 7.1126355013550135,
          numericWeight: 9,
          amount: 3,
        },
        {
          conceito: 'O',
          weight: 0,
          count: 3,
          eadCount: 0,
          cr_medio: 0.8697409915266298,
          numeric: 2.609222974579889,
          numericWeight: 0,
          amount: 3,
        },
        {
          conceito: 'A',
          weight: 4,
          count: 57,
          eadCount: 0,
          cr_medio: 2.1725711610983938,
          numeric: 123.83655618260845,
          numericWeight: 228,
          amount: 57,
        },
      ],
      numericWeight: 243,
      numeric: 145.7640717353198,
      amount: 70,
      count: 70,
      eadCount: 0,
      cr_professor: 3.4714285714285715,
      teacher: null,
      cr_medio: 2.0823438819331397,
    },
    {
      _id: {
        mainTeacher: '5bf5fb65d741524f090c91cb',
      },
      distribution: [
        {
          conceito: 'C',
          weight: 2,
          count: 1,
          eadCount: 0,
          cr_medio: 2.5047619047619047,
          numeric: 2.5047619047619047,
          numericWeight: 2,
          amount: 1,
        },
        {
          conceito: 'F',
          weight: 0,
          count: 1,
          eadCount: 0,
          cr_medio: 1.5719298245614035,
          numeric: 1.5719298245614035,
          numericWeight: 0,
          amount: 1,
        },
      ],
      numericWeight: 2,
      numeric: 4.076691729323308,
      amount: 2,
      count: 2,
      eadCount: 0,
      cr_professor: 1,
      teacher: {
        alias: [],
        _id: '5bf5fb65d741524f090c91cb',
        name: 'Leonardo De Olive Ferreira',
        updatedAt: '2018-11-22T00:42:13.859Z',
        createdAt: '2018-11-22T00:42:13.859Z',
        __v: 0,
      },
      cr_medio: 2.038345864661654,
    },
    {
      _id: {
        mainTeacher: '5bf5fb65d741524f090c9302',
      },
      distribution: [
        {
          conceito: 'F',
          weight: 0,
          count: 3,
          eadCount: 0,
          cr_medio: 1.5287111051411684,
          numeric: 4.586133315423505,
          numericWeight: 0,
          amount: 3,
        },
        {
          conceito: 'C',
          weight: 2,
          count: 5,
          eadCount: 0,
          cr_medio: 2.4295174311766643,
          numeric: 12.147587155883322,
          numericWeight: 10,
          amount: 5,
        },
        {
          conceito: 'D',
          weight: 1,
          count: 3,
          eadCount: 0,
          cr_medio: 2.622262187394013,
          numeric: 7.866786562182039,
          numericWeight: 3,
          amount: 3,
        },
        {
          conceito: 'A',
          weight: 4,
          count: 48,
          eadCount: 0,
          cr_medio: 2.7993004615414345,
          numeric: 134.36642215398885,
          numericWeight: 192,
          amount: 48,
        },
        {
          conceito: 'B',
          weight: 3,
          count: 3,
          eadCount: 0,
          cr_medio: 2.3054677827084764,
          numeric: 6.91640334812543,
          numericWeight: 9,
          amount: 3,
        },
      ],
      numericWeight: 214,
      numeric: 165.88333253560316,
      amount: 62,
      count: 62,
      eadCount: 0,
      cr_professor: 3.4516129032258065,
      teacher: {
        alias: [],
        _id: '5bf5fb65d741524f090c9302',
        name: 'Sungki Jung',
        updatedAt: '2018-11-22T00:42:13.862Z',
        createdAt: '2018-11-22T00:42:13.862Z',
        __v: 0,
      },
      cr_medio: 2.6755376215419866,
    },
    {
      _id: {
        mainTeacher: '5bf5fb65d741524f090c92a8',
      },
      distribution: [
        {
          conceito: 'B',
          weight: 3,
          count: 2,
          eadCount: 0,
          cr_medio: 2.913249765698219,
          numeric: 5.826499531396438,
          numericWeight: 6,
          amount: 2,
        },
        {
          conceito: 'C',
          weight: 2,
          count: 3,
          eadCount: 0,
          cr_medio: 2.638529185863743,
          numeric: 7.91558755759123,
          numericWeight: 6,
          amount: 3,
        },
        {
          conceito: 'D',
          weight: 1,
          count: 3,
          eadCount: 0,
          cr_medio: 3.026478315374133,
          numeric: 9.079434946122399,
          numericWeight: 3,
          amount: 3,
        },
        {
          conceito: 'A',
          weight: 4,
          count: 2,
          eadCount: 0,
          cr_medio: 3.011052486809532,
          numeric: 6.022104973619064,
          numericWeight: 8,
          amount: 2,
        },
        {
          conceito: 'O',
          weight: 0,
          count: 9,
          eadCount: 0,
          cr_medio: 1.6712077454614223,
          numeric: 15.040869709152801,
          numericWeight: 0,
          amount: 9,
        },
        {
          conceito: 'F',
          weight: 0,
          count: 2,
          eadCount: 0,
          cr_medio: 2.087941859465038,
          numeric: 4.175883718930076,
          numericWeight: 0,
          amount: 2,
        },
      ],
      numericWeight: 23,
      numeric: 48.06038043681201,
      amount: 21,
      count: 21,
      eadCount: 0,
      cr_professor: 1.0952380952380953,
      teacher: {
        alias: [],
        _id: '5bf5fb65d741524f090c92a8',
        name: 'Reinaldo Marcondes Orselli',
        updatedAt: '2018-11-22T00:42:13.861Z',
        createdAt: '2018-11-22T00:42:13.861Z',
        __v: 0,
      },
      cr_medio: 2.2885895446100957,
    },
    {
      _id: {
        mainTeacher: '5bf5fb65d741524f090c91bd',
      },
      distribution: [
        {
          conceito: 'F',
          weight: 0,
          count: 7,
          eadCount: 0,
          cr_medio: 2.029054682446616,
          numeric: 14.203382777126311,
          numericWeight: 0,
          amount: 7,
        },
        {
          conceito: 'C',
          weight: 2,
          count: 9,
          eadCount: 0,
          cr_medio: 2.492458997802586,
          numeric: 22.432130980223274,
          numericWeight: 18,
          amount: 9,
        },
        {
          conceito: 'D',
          weight: 1,
          count: 8,
          eadCount: 0,
          cr_medio: 2.1145306053186297,
          numeric: 16.916244842549037,
          numericWeight: 8,
          amount: 8,
        },
        {
          conceito: 'B',
          weight: 3,
          count: 4,
          eadCount: 0,
          cr_medio: 2.8162601814715784,
          numeric: 11.265040725886314,
          numericWeight: 12,
          amount: 4,
        },
        {
          conceito: 'O',
          weight: 0,
          count: 7,
          eadCount: 0,
          cr_medio: 1.8213120787001844,
          numeric: 12.74918455090129,
          numericWeight: 0,
          amount: 7,
        },
      ],
      numericWeight: 38,
      numeric: 77.56598387668623,
      amount: 35,
      count: 35,
      eadCount: 0,
      cr_professor: 1.0857142857142856,
      teacher: {
        alias: [],
        _id: '5bf5fb65d741524f090c91bd',
        name: 'Karl Peter Burr',
        updatedAt: '2018-11-22T00:42:13.859Z',
        createdAt: '2018-11-22T00:42:13.859Z',
        __v: 0,
      },
      cr_medio: 2.2161709679053208,
    },
    {
      _id: {
        mainTeacher: '5bf5fb65d741524f090c920d',
      },
      distribution: [
        {
          conceito: 'D',
          weight: 1,
          count: 33,
          eadCount: 0,
          cr_medio: 2.3778971866418517,
          numeric: 78.4706071591811,
          numericWeight: 33,
          amount: 33,
        },
        {
          conceito: 'O',
          weight: 0,
          count: 32,
          eadCount: 0,
          cr_medio: 1.6239822434584745,
          numeric: 51.967431790671185,
          numericWeight: 0,
          amount: 32,
        },
        {
          conceito: 'C',
          weight: 2,
          count: 47,
          eadCount: 0,
          cr_medio: 2.726721946293467,
          numeric: 128.15593147579295,
          numericWeight: 94,
          amount: 47,
        },
        {
          conceito: 'A',
          weight: 4,
          count: 25,
          eadCount: 0,
          cr_medio: 3.3177581246629297,
          numeric: 82.94395311657324,
          numericWeight: 100,
          amount: 25,
        },
        {
          conceito: 'B',
          weight: 3,
          count: 25,
          eadCount: 0,
          cr_medio: 3.203198041258567,
          numeric: 80.07995103146418,
          numericWeight: 75,
          amount: 25,
        },
        {
          conceito: 'F',
          weight: 0,
          count: 53,
          eadCount: 0,
          cr_medio: 2.1118805531839087,
          numeric: 111.92966931874716,
          numericWeight: 0,
          amount: 53,
        },
      ],
      numericWeight: 302,
      numeric: 533.5475438924298,
      amount: 215,
      count: 215,
      eadCount: 0,
      cr_professor: 1.4046511627906977,
      teacher: {
        alias: [],
        _id: '5bf5fb65d741524f090c920d',
        name: 'Marcelo Tanaka Hayashi',
        updatedAt: '2018-11-22T00:42:13.860Z',
        createdAt: '2018-11-22T00:42:13.860Z',
        __v: 0,
      },
      cr_medio: 2.4816164832206034,
    },
  ],
};

export const concepts = { A: 14, B: 17, C: 3, F: 1, O: 2 };

export const teacher: TeacherReview = {
  teacher: {
    _id: '5bf5fb65d741524f090c9215',
    name: 'Marcio De Souza Werneck',
  },
  general: {
    count: 744,
    eadCount: 45,
    distribution: [
      {
        conceito: 'A',
        count: 99,
        cr_medio: 2.6455236320121283,
        eadCount: 5,
      },
      {
        conceito: 'F',
        count: 6,
        cr_medio: 1.9349798718247353,
        eadCount: 0,
      },
      {
        conceito: 'C',
        count: 195,
        cr_medio: 2.5302636970469656,
        eadCount: 21,
      },
      {
        conceito: 'D',
        count: 31,
        cr_medio: 2.1684202365141143,
        eadCount: 4,
      },
      {
        conceito: 'B',
        count: 389,
        cr_medio: 2.5264700613037285,
        eadCount: 13,
      },
      {
        conceito: 'O',
        count: 24,
        cr_medio: 1.6427222832134185,
        eadCount: 2,
      },
    ],
  },
  specific: [
    {
      _id: {
        _id: '5bf5fbdb436c414f35a8f000',
        name: 'ecologia vegetal',
      },
      count: 180,
      eadCount: 0,
      distribution: [
        {
          conceito: 'A',
          count: 66,
          cr_medio: 2.6783484864700755,
          eadCount: 2,
        },
        {
          conceito: 'F',
          count: 2,
          cr_medio: 1.3530165385511297,
          eadCount: 0,
        },
        {
          conceito: 'C',
          count: 28,
          cr_medio: 2.1008734210529556,
          eadCount: 0,
        },
        {
          conceito: 'D',
          count: 8,
          cr_medio: 2.1403753742993654,
          eadCount: 0,
        },
        {
          conceito: 'B',
          count: 67,
          cr_medio: 2.3700434465740368,
          eadCount: 6,
        },
        {
          conceito: 'O',
          count: 9,
          cr_medio: 1.9192349001880922,
          eadCount: 0,
        },
      ],
    },
    {
      _id: {
        _id: '5bf5fbdb436c414f35a8ef87',
        name: 'biodiversidade: interações entre organismos e ambiente',
      },
      count: 173,
      eadCount: 0,
      distribution: [
        {
          conceito: 'C',
          count: 97,
          cr_medio: 2.7669518751783175,
          eadCount: 21,
        },
        {
          conceito: 'A',
          count: 8,
          cr_medio: 2.9103081586169823,
          eadCount: 3,
        },
        {
          conceito: 'D',
          count: 11,
          cr_medio: 2.405227479803918,
          eadCount: 4,
        },
        {
          conceito: 'B',
          count: 45,
          cr_medio: 2.8680855412183583,
          eadCount: 7,
        },
        {
          conceito: 'O',
          count: 9,
          cr_medio: 1.2386878944534527,
          eadCount: 2,
        },
        {
          conceito: 'F',
          count: 3,
          cr_medio: 2.1666666666666665,
          eadCount: 0,
        },
      ],
    },
    {
      _id: {
        _id: '5bf5fbdc436c414f35a8f323',
        name: 'transformações nos seres vivos e ambiente',
      },
      count: 75,
      eadCount: 0,
      distribution: [
        {
          conceito: 'D',
          count: 7,
          cr_medio: 2.6476190476190475,
          eadCount: 0,
        },
        {
          conceito: 'B',
          count: 44,
          cr_medio: 2.741025641025641,
          eadCount: 0,
        },
        {
          conceito: 'C',
          count: 24,
          cr_medio: 2.445299145299145,
          eadCount: 0,
        },
      ],
    },
    {
      _id: {
        _id: '5bf5fbdc436c414f35a8f251',
        name: 'práticas de ecologia',
      },
      count: 38,
      eadCount: 0,
      distribution: [
        {
          conceito: 'C',
          count: 7,
          cr_medio: 2.228636032684617,
          eadCount: 0,
        },
        {
          conceito: 'B',
          count: 18,
          cr_medio: 2.081113720432631,
          eadCount: 0,
        },
        {
          conceito: 'O',
          count: 1,
          cr_medio: 2.361111111111111,
          eadCount: 0,
        },
        {
          conceito: 'A',
          count: 12,
          cr_medio: 2.290759378363145,
          eadCount: 0,
        },
      ],
    },
    {
      _id: {
        _id: '5bf5fbdc436c414f35a8f1d1',
        name: 'origem da vida e diversidade dos seres vivos',
      },
      count: 3,
      eadCount: 0,
      distribution: [
        {
          conceito: 'D',
          count: 2,
          cr_medio: 1.0380116959064327,
          eadCount: 0,
        },
        {
          conceito: 'C',
          count: 1,
          cr_medio: 2.1666666666666665,
          eadCount: 0,
        },
      ],
    },
    {
      _id: {
        _id: '5bf5fbdb436c414f35a8f06f',
        name: 'evolução e diversificação da vida na terra',
      },
      count: 275,
      eadCount: 0,
      distribution: [
        {
          conceito: 'B',
          count: 215,
          cr_medio: 2.339766020633767,
          eadCount: 0,
        },
        {
          conceito: 'A',
          count: 13,
          cr_medio: 2.636341777586947,
          eadCount: 0,
        },
        {
          conceito: 'F',
          count: 1,
          cr_medio: 2.4038461538461537,
          eadCount: 0,
        },
        {
          conceito: 'C',
          count: 38,
          cr_medio: 2.152517483632586,
          eadCount: 0,
        },
        {
          conceito: 'O',
          count: 5,
          cr_medio: 1.649040465565911,
          eadCount: 0,
        },
        {
          conceito: 'D',
          count: 3,
          cr_medio: 0.43137254901960786,
          eadCount: 0,
        },
      ],
    },
  ],
};

export const subject: SubjectInfo = {
  subject: {
    _id: '5bf5fbdb436c414f35a8ef4a',
    name: 'Aeroelasticidade',
  },
  general: {
    count: 310,
    eadCount: 0,
    distribution: [
      {
        conceito: 'B',
        count: 71,
        cr_medio: 2.8044017496119342,
        eadCount: 0,
      },
      {
        conceito: 'F',
        count: 35,
        cr_medio: 2.0032813601784296,
        eadCount: 0,
      },
      {
        conceito: 'A',
        count: 49,
        cr_medio: 3.0051039407995486,
        eadCount: 0,
      },
      {
        conceito: 'C',
        count: 72,
        cr_medio: 2.3277327594269224,
        eadCount: 0,
      },
      {
        conceito: 'O',
        count: 27,
        cr_medio: 1.7865796477501363,
        eadCount: 0,
      },
      {
        conceito: 'D',
        count: 56,
        cr_medio: 2.1818904780560753,
        eadCount: 0,
      },
    ],
  },
  specific: [
    {
      _id: {
        mainTeacher: null,
      },
      count: 23,
      cr_professor: 2.227272727272727,
      cr_medio: 2.668427021660066,
      distribution: [
        {
          conceito: 'B',
          count: 6,
          cr_medio: 3.0549797572950452,
          eadCount: 0,
        },
        {
          conceito: 'F',
          count: 1,
          cr_medio: 2.66839378238342,
          eadCount: 0,
        },
        {
          conceito: 'A',
          count: 4,
          cr_medio: 3.212172920692641,
          eadCount: 0,
        },
        {
          conceito: 'C',
          count: 4,
          cr_medio: 2.4165580021043382,
          eadCount: 0,
        },
        {
          conceito: 'C',
          count: 4,
          cr_medio: 2.1508032437203104,
          eadCount: 0,
        },
        {
          conceito: 'F',
          count: 2,
          cr_medio: 2.6039356799358804,
          eadCount: 0,
        },
        {
          conceito: 'O',
          count: 1,
          cr_medio: 1.3221476510067114,
          eadCount: 0,
        },
        {
          conceito: 'D',
          count: 1,
          cr_medio: 2.4755244755244754,
          eadCount: 0,
        },
      ],
      teacher: null,
    },
    {
      _id: {
        mainTeacher: '5bf5fb65d741524f090c900e',
      },
      count: 30,
      cr_professor: 0.4,
      cr_medio: 2.1201455695939764,
      distribution: [
        {
          conceito: 'C',
          count: 1,
          cr_medio: 2.5098039215686274,
          eadCount: 0,
        },
        {
          conceito: 'F',
          count: 10,
          cr_medio: 2.10913750783631,
          eadCount: 0,
        },
        {
          conceito: 'D',
          count: 10,
          cr_medio: 2.2888836900477765,
          eadCount: 0,
        },
        {
          conceito: 'O',
          count: 9,
          cr_medio: 1.9015945763788669,
          eadCount: 0,
        },
      ],
      teacher: {
        _id: '5bf5fb65d741524f090c900e',
        name: 'Adrian Marcel Zalmanovici',
      },
    },
    {
      _id: {
        mainTeacher: '5bf5fb65d741524f090c90a0',
      },
      count: 226,
      cr_professor: 2.0530973451327434,
      cr_medio: 2.4913392623707575,
      distribution: [
        {
          conceito: 'D',
          count: 42,
          cr_medio: 2.1538375420077838,
          eadCount: 0,
        },
        {
          conceito: 'O',
          count: 16,
          cr_medio: 1.7888415094273231,
          eadCount: 0,
        },
        {
          conceito: 'F',
          count: 20,
          cr_medio: 1.882662301648487,
          eadCount: 0,
        },
        {
          conceito: 'A',
          count: 35,
          cr_medio: 3.21469852801272,
          eadCount: 0,
        },
        {
          conceito: 'B',
          count: 56,
          cr_medio: 2.840074780127966,
          eadCount: 0,
        },
        {
          conceito: 'C',
          count: 57,
          cr_medio: 2.3640026347376506,
          eadCount: 0,
        },
      ],
      teacher: {
        _id: '5bf5fb65d741524f090c90a0',
        name: 'Cesar Monzu Freire',
      },
    },
    {
      _id: {
        mainTeacher: '5bf5fb65d741524f090c91cb',
      },
      count: 31,
      cr_professor: 2.6451612903225805,
      cr_medio: 2.1554055886272145,
      distribution: [
        {
          conceito: 'D',
          count: 3,
          cr_medio: 2.120109543603686,
          eadCount: 0,
        },
        {
          conceito: 'C',
          count: 6,
          cr_medio: 2.026364139417082,
          eadCount: 0,
        },
        {
          conceito: 'A',
          count: 10,
          cr_medio: 2.188695293596213,
          eadCount: 0,
        },
        {
          conceito: 'F',
          count: 2,
          cr_medio: 1.7469806763285023,
          eadCount: 0,
        },
        {
          conceito: 'O',
          count: 1,
          cr_medio: 1.1796875,
          eadCount: 0,
        },
        {
          conceito: 'B',
          count: 9,
          cr_medio: 2.415384221278995,
          eadCount: 0,
        },
      ],
      teacher: {
        _id: '5bf5fb65d741524f090c91cb',
        name: 'Leonardo De Olive Ferreira',
      },
    },
  ],
};

export const comments: GetCommentResponse = {
  data: [
    {
      _id: '5cceea2a69de150010bf5153',
      comment:
        'A matéria foi basicamente apresentações, ela disponibilizou todas as aulas no TIDIA e os grupos tinham que apresentar o tema da aula utilizando notícias e outras fontes. A principal dificuldade foi organizar o que cada grupo iria apresentar e como eram muitos grupos, era uma apresentação a cada 2 semanas. Apesar dela criticar bastante as apresentações, as notas foram altas.',
      createdAt: '2019-05-05T13:50:34.815Z',
      enrollment: {
        conceito: 'A',
        quad: 2,
        season: '2018:2',
        year: 2018,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      reactionsCount: {
        like: 1,
        recommendation: 2,
      },
      subject: {
        name: 'Computadores, Ética e Sociedade',
      },
    },
    {
      _id: '5cd8c0ba396fcc00101b8a4e',
      comment:
        'As aulas consistem em apresentações dos alunos sobre matérias, notícias de jornais, etc, sobre o tema que ela pediu. Professora exigente nos trabalhos, sempre irá reclamar de algo, dificilmente estará satisfeita, mas no geral, apesar das reclamações na apresentação, as notas não são tão ruins quanto parecem e dá para passar tranquilamente fazendo tudo. As notas das apresentações são em grupo, então mesmo caso você não fale nada durante a apresentação ganhará nota mesmo assim.',
      createdAt: '2019-05-13T00:56:26.759Z',
      enrollment: {
        conceito: 'C',
        quad: 1,
        year: 2019,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      reactionsCount: {
        recommendation: 1,
      },
      subject: {
        name: 'Vida Artificial na Computação',
      },
    },
    {
      _id: '5cd0a138a3b6cc00108a5b42',
      comment:
        'Professora tranquila; Aulas com slides; Cobra presença;  Nas provas apenas cobrou coisas sobre robomind nada de programação (java).',
      createdAt: '2019-05-06T21:03:52.607Z',
      enrollment: {
        conceito: 'B',
        quad: 3,
        year: 2017,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      reactionsCount: {
        like: 0,
        recommendation: 1,
      },
      subject: {
        name: 'Bases Computacionais da Ciência',
      },
    },
    {
      _id: '6552548e0796105c52752e20',
      comment: 'tanto faz tanto fez essa matéria. muito legal e A fácil.',
      createdAt: '2023-11-13T16:53:34.417Z',
      enrollment: {
        conceito: 'A',
        quad: 2,
        year: 2023,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      subject: {
        name: 'Vida Artificial na Computação',
      },
    },
    {
      _id: '654962d8a2778980c8958ae9',
      comment:
        'Meio questionável kkkk, a gente tinha que pesquisar sobre o assunto antes da aula e fazer uma apresentação, sendo que ela nem explicava nada. Nas apresentações, parecia que ela ia cansando durante a aula e sempre era mais chata com os últimos grupos. A avaliação foi a criação de um livro jogo sobre os conceitos da matéria (que na verdade foi bem legal), mas as aulas em si eram estranhas, provavelmente não iria de novo.',
      createdAt: '2023-11-06T22:04:08.615Z',
      enrollment: {
        conceito: 'A',
        quad: 2,
        year: 2023,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      subject: {
        name: 'Vida Artificial na Computação',
      },
    },
    {
      _id: '6546bb37a2778980c89067d7',
      comment:
        'Não tem prova, teve só um projeto para criar um jogo no figma com temas sobre vida artificial. Ela não dá aula, faz vários trabalhos em grupo e discussões ao longo das aulas. Cobra presença.',
      createdAt: '2023-11-04T21:44:23.253Z',
      enrollment: {
        conceito: 'A',
        quad: 2,
        year: 2023,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      subject: {
        name: 'Vida Artificial na Computação',
      },
    },
    {
      _id: '6532fa967e651fb5741f06f4',
      comment:
        'Matéria mais nada a ver que eu tive na UFABC. Mandou a gente fazer um projeto de IA pra ajudar a automatizar duas hortas, uma delas nao tinha nem energia elétrica, enquanto a outra o orçamento não podia passar de 500 reais contabilizando mão de obra e material. Ela não gosta de dar aula e vai fazer de tudo pra não dar mesmo',
      createdAt: '2023-10-20T22:09:26.446Z',
      enrollment: {
        conceito: 'A',
        quad: 3,
        year: 2022,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      subject: {
        name: 'Inteligência Artificial',
      },
    },
    {
      _id: '652ed4973dcd041534e821c6',
      comment:
        'A disciplina foi basicamente apresentações e desenvolver um projeto de irrigação automática para uma horta. O problema é que de IA não teve nada, a horta sequer tinha energia elétrica e tínhamos que fazer tudo dentro de um orçamento apertado, parecia mais uma disciplina de engenharia unificada com algumas citações de IA. Recomendo se quer passar facilmente, pois ela dava uma de louca durante os feedbacks das apresentações mas não dava nota baixa pra ninguém. Agora se quer aprender alguma coisa sobre IA ou alguma coisa da área da computação, não recomendo, você aprenderia 10 vezes mais sobre IA com qualquer professor aleatório da licenciatura do que com ela.',
      createdAt: '2023-10-17T18:38:15.285Z',
      enrollment: {
        conceito: 'A',
        quad: 3,
        year: 2022,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      subject: {
        name: 'Inteligência Artificial',
      },
    },
    {
      _id: '62c738366e34310011b73c9e',
      comment: 'doente da cabeça',
      createdAt: '2022-07-07T19:47:02.533Z',
      enrollment: {
        conceito: 'B',
        quad: 2,
        season: '2018:2',
        year: 2018,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      reactionsCount: {
        like: 0,
      },
      subject: {
        name: 'Computadores, Ética e Sociedade',
      },
    },
    {
      _id: '62c736d76e34310011b7202f',
      comment: 'doente da cabeça.',
      createdAt: '2022-07-07T19:41:11.713Z',
      enrollment: {
        conceito: 'B',
        quad: 1,
        year: 2019,
      },
      myReactions: {
        like: false,
        recommendation: false,
      },
      subject: {
        name: 'Vida Artificial na Computação',
      },
    },
  ],
  total: 24,
};

export const userCreateComment: CreateCommentRequest = {
  enrollment: '123123123123fffff',
  comment: 'Test Comment',
  type: 'teoria',
};

export const userUpdateComment: UpdateCommentRequest = {
  id: '111',
  comment: 'Test Comment 2',
};

export const teacherSummary: TeacherSummary = {
  commentsCount: 12,
  didacticQuality: 4.5,
  summary:
    'Professor bem avaliado por explicar com clareza e disponibilizar material de apoio.',
  takesAttendance: false,
  teacher: '5bf5fb65d741524f090c9215',
  usesMoodle: false,
  usesSigaa: true,
};

export const teacherSearch: SearchTeacher = {
  total: 207,
  data: [
    {
      _id: '5bf5fb65d741524f090c900a',
      name: 'Acacio Sidinei Almeida Santos',
    },
    {
      _id: '5bf5fb65d741524f090c9010',
      name: 'Adriana Capuano De Oliveira',
    },
    {
      _id: '5bf5fb65d741524f090c9020',
      name: 'Alexandre Acacio De Andrade',
    },
    {
      _id: '5bf5fb65d741524f090c9025',
      name: 'Alexandre Jose De Castro Lanfredi',
    },
    {
      _id: '5bf5fb65d741524f090c9027',
      name: 'Alexandre Zatkovskis Carvalho',
    },
    {
      _id: '5bf5fb65d741524f090c902e',
      name: 'Aline Diniz Cabral',
    },
    {
      _id: '5bf5fb65d741524f090c9036',
      name: 'Ana Carolina Boero',
    },
    {
      _id: '5bf5fb65d741524f090c9037',
      name: 'Ana Carolina Quirino Simoes',
    },
    {
      _id: '5bf5fb65d741524f090c9038',
      name: 'Ana Carolina Santos De Souza Galvao',
    },
    {
      _id: '5bf5fb65d741524f090c903a',
      name: 'Ana Keila Mosca Pinezi',
    },
  ],
};

export const subjectSearch: SearchSubject = {
  total: 760,
  data: [
    {
      _id: '5bf5fbdb436c414f35a8ef4a',
      name: 'Aeroelasticidade',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef46',
      name: 'Administração Municipal e Desenvolvimento Local',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef47',
      name: 'Administração Pública e Reforma do Estado em Perspectiva Comparada',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef48',
      name: 'Aerodinâmica I',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef49',
      name: 'Aerodinâmica II',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef4b',
      name: 'Aeronáutica I-A',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef4c',
      name: 'Aeronáutica I-B',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef4d',
      name: 'Aeronáutica II',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef50',
      name: 'Antropologia Filosófica',
    },
    {
      _id: '5bf5fbdb436c414f35a8ef54',
      name: 'Análise Econômica de Projetos',
    },
  ],
};
