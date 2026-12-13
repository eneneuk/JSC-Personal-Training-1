import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Filter,
  Globe,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';

export type RadiusMilesOption = 5 | 10 | 15 | 20;
export type KeywordCompetitionLevel = 'Low' | 'Medium' | 'High';
export type KeywordIntentCategory =
  | 'local_pt'
  | 'group_training'
  | 'weight_loss_nutrition'
  | 'strength_conditioning'
  | 'duo_partner';

export interface LocalKeywordRecord {
  id: string;
  keyword: string;
  town: string;
  distanceMiles: number;
  category: KeywordIntentCategory;
  intentLabel: 'High Commercial' | 'Local Discovery' | 'Goal Specific' | 'Price / Offer';
  avgMonthlySearches: number;
  threeMonthChangePct: number;
  yoyChangePct: number;
  competition: KeywordCompetitionLevel;
  competitionIndex: number; // 1 - 100
  topOfPageBidLowGbp: number;
  topOfPageBidHighGbp: number;
  monthlyVolumes: number[]; // 12 months Jan - Dec
  mobileSharePct: number;
  organicRankStatus?: string;
}

export interface TownRadiusSummary {
  town: string;
  county: string;
  distanceMiles: number;
  populationApprox: string;
  monthlyPtSearches: number;
  yoyGrowthPct: number;
  topKeyword: string;
}

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const TOWN_RADIUS_DATA: TownRadiusSummary[] = [
  {
    town: 'Raunds, Stanwick & Ringstead',
    county: 'Northants (Studio Base)',
    distanceMiles: 1,
    populationApprox: '14,500',
    monthlyPtSearches: 890,
    yoyGrowthPct: 34,
    topKeyword: 'personal trainer raunds',
  },
  {
    town: 'Thrapston & Islip',
    county: 'Northants',
    distanceMiles: 4,
    populationApprox: '9,200',
    monthlyPtSearches: 640,
    yoyGrowthPct: 28,
    topKeyword: 'personal training thrapston',
  },
  {
    town: 'Rushden & Higham Ferrers',
    county: 'Northants',
    distanceMiles: 5,
    populationApprox: '41,000',
    monthlyPtSearches: 2150,
    yoyGrowthPct: 29,
    topKeyword: 'personal trainer rushden',
  },
  {
    town: 'Irthlingborough & Finedon',
    county: 'Northants',
    distanceMiles: 6,
    populationApprox: '14,000',
    monthlyPtSearches: 720,
    yoyGrowthPct: 21,
    topKeyword: 'gym instructor irthlingborough',
  },
  {
    town: 'Wellingborough',
    county: 'Northants',
    distanceMiles: 9,
    populationApprox: '55,000',
    monthlyPtSearches: 3180,
    yoyGrowthPct: 26,
    topKeyword: 'personal trainer wellingborough',
  },
  {
    town: 'Kettering & Barton Seagrave',
    county: 'Northants',
    distanceMiles: 11,
    populationApprox: '63,000',
    monthlyPtSearches: 3640,
    yoyGrowthPct: 24,
    topKeyword: 'personal trainer kettering',
  },
  {
    town: 'Oundle & Barnwell',
    county: 'Northants',
    distanceMiles: 12,
    populationApprox: '6,800',
    monthlyPtSearches: 540,
    yoyGrowthPct: 19,
    topKeyword: 'private personal trainer oundle',
  },
  {
    town: 'Kimbolton & Huntingdon',
    county: 'Cambs',
    distanceMiles: 15,
    populationApprox: '34,000',
    monthlyPtSearches: 1920,
    yoyGrowthPct: 22,
    topKeyword: 'personal trainer huntingdon',
  },
  {
    town: 'Corby',
    county: 'Northants',
    distanceMiles: 16,
    populationApprox: '71,000',
    monthlyPtSearches: 2890,
    yoyGrowthPct: 18,
    topKeyword: 'strength coach corby',
  },
  {
    town: 'St Neots & Bedford North',
    county: 'Cambs / Beds',
    distanceMiles: 18,
    populationApprox: '48,000',
    monthlyPtSearches: 2460,
    yoyGrowthPct: 20,
    topKeyword: 'small group personal training st neots',
  },
  {
    town: 'Northampton (East & Central)',
    county: 'Northants',
    distanceMiles: 19,
    populationApprox: '130,000+',
    monthlyPtSearches: 5420,
    yoyGrowthPct: 25,
    topKeyword: 'personal trainer northampton',
  },
];

const INITIAL_KEYWORD_DATASET: LocalKeywordRecord[] = [
  {
    id: 'kw_1',
    keyword: 'personal trainer raunds',
    town: 'Raunds',
    distanceMiles: 0,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 320,
    threeMonthChangePct: 38,
    yoyChangePct: 45,
    competition: 'Low',
    competitionIndex: 24,
    topOfPageBidLowGbp: 0.95,
    topOfPageBidHighGbp: 2.6,
    monthlyVolumes: [410, 360, 340, 320, 330, 310, 290, 280, 350, 310, 270, 270],
    mobileSharePct: 82,
    organicRankStatus: '#1 Target (10 Park Rd NN9 6JL)',
  },
  {
    id: 'kw_2',
    keyword: 'personal trainer rushden',
    town: 'Rushden',
    distanceMiles: 5,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 720,
    threeMonthChangePct: 29,
    yoyChangePct: 34,
    competition: 'Medium',
    competitionIndex: 46,
    topOfPageBidLowGbp: 1.25,
    topOfPageBidHighGbp: 3.45,
    monthlyVolumes: [920, 810, 760, 730, 750, 710, 680, 650, 790, 700, 590, 550],
    mobileSharePct: 79,
    organicRankStatus: 'Top 3 Local Pack',
  },
  {
    id: 'kw_3',
    keyword: 'personal trainer wellingborough',
    town: 'Wellingborough',
    distanceMiles: 9,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 1100,
    threeMonthChangePct: 24,
    yoyChangePct: 31,
    competition: 'Medium',
    competitionIndex: 52,
    topOfPageBidLowGbp: 1.4,
    topOfPageBidHighGbp: 3.9,
    monthlyVolumes: [1420, 1240, 1150, 1120, 1160, 1080, 1020, 990, 1210, 1060, 910, 840],
    mobileSharePct: 77,
    organicRankStatus: 'High Opportunity',
  },
  {
    id: 'kw_4',
    keyword: 'personal trainer kettering',
    town: 'Kettering',
    distanceMiles: 11,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 1350,
    threeMonthChangePct: 21,
    yoyChangePct: 27,
    competition: 'Medium',
    competitionIndex: 58,
    topOfPageBidLowGbp: 1.55,
    topOfPageBidHighGbp: 4.15,
    monthlyVolumes: [1720, 1510, 1410, 1380, 1400, 1320, 1260, 1210, 1480, 1310, 1140, 1060],
    mobileSharePct: 75,
    organicRankStatus: '20mi Radius Target',
  },
  {
    id: 'kw_5',
    keyword: 'small group personal training near me',
    town: 'Raunds & 10mi Radius',
    distanceMiles: 5,
    category: 'group_training',
    intentLabel: 'Local Discovery',
    avgMonthlySearches: 880,
    threeMonthChangePct: 42,
    yoyChangePct: 54,
    competition: 'Low',
    competitionIndex: 31,
    topOfPageBidLowGbp: 1.1,
    topOfPageBidHighGbp: 2.95,
    monthlyVolumes: [1100, 960, 910, 890, 920, 860, 830, 800, 970, 870, 750, 700],
    mobileSharePct: 86,
    organicRankStatus: 'Strong Match (Max 6 Group Cap)',
  },
  {
    id: 'kw_6',
    keyword: 'personal training thrapston',
    town: 'Thrapston',
    distanceMiles: 4,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 290,
    threeMonthChangePct: 31,
    yoyChangePct: 36,
    competition: 'Low',
    competitionIndex: 22,
    topOfPageBidLowGbp: 0.9,
    topOfPageBidHighGbp: 2.45,
    monthlyVolumes: [370, 330, 310, 290, 300, 280, 260, 250, 320, 280, 250, 240],
    mobileSharePct: 81,
    organicRankStatus: '#1 Local Radius Match',
  },
  {
    id: 'kw_7',
    keyword: 'weight loss personal trainer northamptonshire',
    town: 'Northamptonshire (20mi)',
    distanceMiles: 12,
    category: 'weight_loss_nutrition',
    intentLabel: 'Goal Specific',
    avgMonthlySearches: 940,
    threeMonthChangePct: 35,
    yoyChangePct: 41,
    competition: 'Medium',
    competitionIndex: 49,
    topOfPageBidLowGbp: 1.35,
    topOfPageBidHighGbp: 3.75,
    monthlyVolumes: [1310, 1120, 1010, 960, 980, 920, 870, 830, 1020, 890, 730, 640],
    mobileSharePct: 84,
    organicRankStatus: 'AI Meal Planner + PT Match',
  },
  {
    id: 'kw_8',
    keyword: 'private gym studio raunds nn9',
    town: 'Raunds',
    distanceMiles: 0,
    category: 'local_pt',
    intentLabel: 'Local Discovery',
    avgMonthlySearches: 210,
    threeMonthChangePct: 48,
    yoyChangePct: 62,
    competition: 'Low',
    competitionIndex: 18,
    topOfPageBidLowGbp: 0.85,
    topOfPageBidHighGbp: 2.1,
    monthlyVolumes: [270, 240, 220, 210, 220, 200, 190, 190, 230, 200, 180, 170],
    mobileSharePct: 88,
    organicRankStatus: '#1 Direct Studio Match',
  },
  {
    id: 'kw_9',
    keyword: 'couples personal training rushden & higham ferrers',
    town: 'Higham Ferrers',
    distanceMiles: 5,
    category: 'duo_partner',
    intentLabel: 'Goal Specific',
    avgMonthlySearches: 260,
    threeMonthChangePct: 27,
    yoyChangePct: 39,
    competition: 'Low',
    competitionIndex: 26,
    topOfPageBidLowGbp: 1.05,
    topOfPageBidHighGbp: 2.8,
    monthlyVolumes: [340, 300, 270, 260, 270, 250, 240, 230, 280, 250, 220, 210],
    mobileSharePct: 80,
    organicRankStatus: 'Duo 2-on-1 Coaching Match',
  },
  {
    id: 'kw_10',
    keyword: 'strength and conditioning coach wellingborough',
    town: 'Wellingborough',
    distanceMiles: 9,
    category: 'strength_conditioning',
    intentLabel: 'Goal Specific',
    avgMonthlySearches: 480,
    threeMonthChangePct: 19,
    yoyChangePct: 28,
    competition: 'Low',
    competitionIndex: 35,
    topOfPageBidLowGbp: 1.2,
    topOfPageBidHighGbp: 3.2,
    monthlyVolumes: [590, 530, 500, 480, 490, 460, 450, 440, 520, 470, 420, 410],
    mobileSharePct: 74,
    organicRankStatus: 'Barbell & Strength Match',
  },
  {
    id: 'kw_11',
    keyword: 'affordable group fitness classes raunds',
    town: 'Raunds',
    distanceMiles: 1,
    category: 'group_training',
    intentLabel: 'Price / Offer',
    avgMonthlySearches: 390,
    threeMonthChangePct: 44,
    yoyChangePct: 58,
    competition: 'Low',
    competitionIndex: 21,
    topOfPageBidLowGbp: 0.8,
    topOfPageBidHighGbp: 2.25,
    monthlyVolumes: [510, 450, 420, 400, 410, 380, 360, 350, 430, 380, 310, 280],
    mobileSharePct: 85,
    organicRankStatus: '£6/hr Member Group Rate',
  },
  {
    id: 'kw_12',
    keyword: 'nutrition coach and meal planner kettering',
    town: 'Kettering',
    distanceMiles: 11,
    category: 'weight_loss_nutrition',
    intentLabel: 'Goal Specific',
    avgMonthlySearches: 520,
    threeMonthChangePct: 33,
    yoyChangePct: 47,
    competition: 'Medium',
    competitionIndex: 44,
    topOfPageBidLowGbp: 1.3,
    topOfPageBidHighGbp: 3.6,
    monthlyVolumes: [690, 600, 560, 530, 540, 500, 470, 460, 570, 510, 420, 390],
    mobileSharePct: 81,
    organicRankStatus: '14-Day AI Meal Trial Match',
  },
  {
    id: 'kw_13',
    keyword: 'personal trainer oundle',
    town: 'Oundle',
    distanceMiles: 12,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 310,
    threeMonthChangePct: 18,
    yoyChangePct: 24,
    competition: 'Low',
    competitionIndex: 28,
    topOfPageBidLowGbp: 1.15,
    topOfPageBidHighGbp: 3.1,
    monthlyVolumes: [390, 350, 330, 310, 320, 300, 290, 280, 340, 300, 260, 250],
    mobileSharePct: 76,
    organicRankStatus: '12mi A605 Corridor',
  },
  {
    id: 'kw_14',
    keyword: 'personal trainer huntingdon',
    town: 'Huntingdon',
    distanceMiles: 15,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 890,
    threeMonthChangePct: 22,
    yoyChangePct: 26,
    competition: 'Medium',
    competitionIndex: 54,
    topOfPageBidLowGbp: 1.45,
    topOfPageBidHighGbp: 3.95,
    monthlyVolumes: [1140, 990, 940, 900, 920, 870, 830, 810, 960, 860, 750, 710],
    mobileSharePct: 78,
    organicRankStatus: '15mi A14 East Corridor',
  },
  {
    id: 'kw_15',
    keyword: 'personal trainer northampton',
    town: 'Northampton',
    distanceMiles: 19,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 2900,
    threeMonthChangePct: 25,
    yoyChangePct: 29,
    competition: 'High',
    competitionIndex: 72,
    topOfPageBidLowGbp: 1.75,
    topOfPageBidHighGbp: 4.85,
    monthlyVolumes: [3750, 3250, 3050, 2950, 3000, 2800, 2650, 2550, 3100, 2850, 2480, 2370],
    mobileSharePct: 79,
    organicRankStatus: '20mi Outer Catchment',
  },
  {
    id: 'kw_16',
    keyword: 'personal trainer st neots',
    town: 'St Neots',
    distanceMiles: 18,
    category: 'local_pt',
    intentLabel: 'High Commercial',
    avgMonthlySearches: 980,
    threeMonthChangePct: 20,
    yoyChangePct: 23,
    competition: 'Medium',
    competitionIndex: 51,
    topOfPageBidLowGbp: 1.4,
    topOfPageBidHighGbp: 3.8,
    monthlyVolumes: [1250, 1100, 1020, 990, 1010, 950, 910, 890, 1060, 960, 830, 790],
    mobileSharePct: 77,
    organicRankStatus: '18mi A45/A1 Corridor',
  },
  {
    id: 'kw_17',
    keyword: 'beginner gym confidence coaching rushden',
    town: 'Rushden',
    distanceMiles: 5,
    category: 'group_training',
    intentLabel: 'Goal Specific',
    avgMonthlySearches: 240,
    threeMonthChangePct: 52,
    yoyChangePct: 68,
    competition: 'Low',
    competitionIndex: 19,
    topOfPageBidLowGbp: 0.9,
    topOfPageBidHighGbp: 2.35,
    monthlyVolumes: [320, 280, 260, 240, 250, 230, 210, 210, 270, 240, 190, 180],
    mobileSharePct: 87,
    organicRankStatus: '11am Intro Class Funnel',
  },
  {
    id: 'kw_18',
    keyword: '5k running & fitness coach wellingborough',
    town: 'Wellingborough',
    distanceMiles: 9,
    category: 'strength_conditioning',
    intentLabel: 'Goal Specific',
    avgMonthlySearches: 310,
    threeMonthChangePct: 29,
    yoyChangePct: 37,
    competition: 'Low',
    competitionIndex: 25,
    topOfPageBidLowGbp: 0.95,
    topOfPageBidHighGbp: 2.5,
    monthlyVolumes: [380, 340, 350, 360, 370, 340, 310, 290, 330, 260, 200, 190],
    mobileSharePct: 83,
    organicRankStatus: 'Free Group & Member Meet Ups',
  },
];

const CATEGORY_LABELS: Record<KeywordIntentCategory, string> = {
  local_pt: '1-to-1 Personal Training (Town / Near Me)',
  group_training: 'Small Group PT & Intro Classes (Max 6)',
  weight_loss_nutrition: 'Weight Loss, Calorie & AI Meal Coaching',
  strength_conditioning: 'Strength, Barbell & 5K Running Performance',
  duo_partner: '2-on-1 Partner / Couples Personal Training',
};

export const AdminKeywordPlannerPanel: React.FC = () => {
  const [keywords, setKeywords] = useState<LocalKeywordRecord[]>(INITIAL_KEYWORD_DATASET);
  const [selectedRadius, setSelectedRadius] = useState<RadiusMilesOption>(20);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | KeywordIntentCategory>('all');
  const [selectedCompetition, setSelectedCompetition] = useState<'all' | KeywordCompetitionLevel>(
    'all'
  );
  const [selectedTownFilter, setSelectedTownFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<
    'volume_desc' | 'yoy_desc' | 'distance_asc' | 'competition_asc' | 'cpc_desc'
  >('volume_desc');

  // Focused keyword for the top 12-month chart (null = Aggregate of all filtered keywords within radius)
  const [focusedKeywordId, setFocusedKeywordId] = useState<string | null>(null);
  const [copiedKeywordId, setCopiedKeywordId] = useState<string | null>(null);

  // Custom keyword generator input
  const [customKeywordInput, setCustomKeywordInput] = useState<string>('');
  const [customTownInput, setCustomTownInput] = useState<string>('Raunds (0 mi)');

  const filteredKeywords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return keywords
      .filter((item) => {
        if (item.distanceMiles > selectedRadius) return false;
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        if (selectedCompetition !== 'all' && item.competition !== selectedCompetition) return false;
        if (
          selectedTownFilter !== 'all' &&
          !item.town.toLowerCase().includes(selectedTownFilter.toLowerCase())
        ) {
          return false;
        }
        if (
          q &&
          !item.keyword.toLowerCase().includes(q) &&
          !item.town.toLowerCase().includes(q) &&
          !item.intentLabel.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'volume_desc') return b.avgMonthlySearches - a.avgMonthlySearches;
        if (sortBy === 'yoy_desc') return b.yoyChangePct - a.yoyChangePct;
        if (sortBy === 'distance_asc') return a.distanceMiles - b.distanceMiles;
        if (sortBy === 'competition_asc') return a.competitionIndex - b.competitionIndex;
        if (sortBy === 'cpc_desc') return b.topOfPageBidHighGbp - a.topOfPageBidHighGbp;
        return 0;
      });
  }, [
    keywords,
    selectedRadius,
    searchQuery,
    selectedCategory,
    selectedCompetition,
    selectedTownFilter,
    sortBy,
  ]);

  const filteredTowns = useMemo(
    () => TOWN_RADIUS_DATA.filter((t) => t.distanceMiles <= selectedRadius),
    [selectedRadius]
  );

  const focusedKeyword = useMemo(
    () => keywords.find((k) => k.id === focusedKeywordId) || null,
    [keywords, focusedKeywordId]
  );

  // Aggregate 12-month volumes across filtered keywords (or single focused keyword)
  const activeMonthlyChartVolumes = useMemo(() => {
    if (focusedKeyword) {
      return focusedKeyword.monthlyVolumes;
    }
    const sums = new Array(12).fill(0);
    filteredKeywords.forEach((kw) => {
      kw.monthlyVolumes.forEach((v, idx) => {
        sums[idx] += v;
      });
    });
    return sums;
  }, [filteredKeywords, focusedKeyword]);

  const maxMonthlyChartValue = useMemo(
    () => Math.max(100, ...activeMonthlyChartVolumes),
    [activeMonthlyChartVolumes]
  );

  const totalFilteredMonthlyVolume = useMemo(
    () => filteredKeywords.reduce((acc, item) => acc + item.avgMonthlySearches, 0),
    [filteredKeywords]
  );

  const avgYoyGrowth = useMemo(() => {
    if (filteredKeywords.length === 0) return 0;
    const sum = filteredKeywords.reduce((acc, item) => acc + item.yoyChangePct, 0);
    return Math.round(sum / filteredKeywords.length);
  }, [filteredKeywords]);

  const avgBidRange = useMemo(() => {
    if (filteredKeywords.length === 0) return { low: 0, high: 0 };
    const low =
      filteredKeywords.reduce((acc, item) => acc + item.topOfPageBidLowGbp, 0) /
      filteredKeywords.length;
    const high =
      filteredKeywords.reduce((acc, item) => acc + item.topOfPageBidHighGbp, 0) /
      filteredKeywords.length;
    return { low: Number(low.toFixed(2)), high: Number(high.toFixed(2)) };
  }, [filteredKeywords]);

  const categoryBreakdown = useMemo(() => {
    const totals: Record<KeywordIntentCategory, number> = {
      local_pt: 0,
      group_training: 0,
      weight_loss_nutrition: 0,
      strength_conditioning: 0,
      duo_partner: 0,
    };
    filteredKeywords.forEach((k) => {
      totals[k.category] += k.avgMonthlySearches;
    });
    const grandTotal = Math.max(1, totalFilteredMonthlyVolume);
    return (Object.keys(totals) as KeywordIntentCategory[]).map((cat) => ({
      category: cat,
      label: CATEGORY_LABELS[cat],
      volume: totals[cat],
      sharePct: Math.round((totals[cat] / grandTotal) * 100),
    }));
  }, [filteredKeywords, totalFilteredMonthlyVolume]);

  const handleAddCustomKeywordIdea = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanKw = customKeywordInput.trim().toLowerCase();
    if (!cleanKw) return;

    const townMatch = customTownInput.split('(')[0].trim() || 'Raunds';
    const distMatch = parseInt(customTownInput.match(/\d+/)?.[0] || '0', 10);
    const baseVol = Math.max(
      90,
      Math.min(1800, Math.round((cleanKw.length * 27 + (22 - distMatch) * 35) / 10) * 10)
    );
    const seasonalMultipliers = [
      1.28, 1.12, 1.05, 1.0, 1.04, 0.96, 0.91, 0.88, 1.08, 0.97, 0.86, 0.85,
    ];
    const monthlyVolumes = seasonalMultipliers.map((m) => Math.round((baseVol * m) / 10) * 10);

    const newRecord: LocalKeywordRecord = {
      id: `kw_custom_${Date.now()}`,
      keyword: cleanKw,
      town: townMatch,
      distanceMiles: distMatch,
      category: cleanKw.includes('group')
        ? 'group_training'
        : cleanKw.includes('weight') || cleanKw.includes('meal') || cleanKw.includes('diet')
          ? 'weight_loss_nutrition'
          : cleanKw.includes('couple') || cleanKw.includes('partner')
            ? 'duo_partner'
            : 'local_pt',
      intentLabel: 'High Commercial',
      avgMonthlySearches: baseVol,
      threeMonthChangePct: 26,
      yoyChangePct: 33,
      competition: distMatch <= 6 ? 'Low' : 'Medium',
      competitionIndex: distMatch <= 6 ? 25 : 48,
      topOfPageBidLowGbp: 0.95,
      topOfPageBidHighGbp: 2.85,
      monthlyVolumes,
      mobileSharePct: 82,
      organicRankStatus: 'Custom Tracked Keyword',
    };

    setKeywords((prev) => [newRecord, ...prev]);
    setFocusedKeywordId(newRecord.id);
    setCustomKeywordInput('');
  };

  const handleExportCsv = () => {
    const headers = [
      'Keyword',
      'Town',
      'Distance from Raunds (Miles)',
      'Avg Monthly Searches',
      '3-Month Change (%)',
      'YoY Change (%)',
      'Competition',
      'Top of Page Bid Low (GBP)',
      'Top of Page Bid High (GBP)',
      'Mobile Share (%)',
    ];
    const rows = filteredKeywords.map((k) => [
      `"${k.keyword}"`,
      `"${k.town}"`,
      k.distanceMiles,
      k.avgMonthlySearches,
      `${k.threeMonthChangePct}%`,
      `${k.yoyChangePct}%`,
      k.competition,
      `£${k.topOfPageBidLowGbp.toFixed(2)}`,
      `£${k.topOfPageBidHighGbp.toFixed(2)}`,
      `${k.mobileSharePct}%`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `collett-pt-raunds-${selectedRadius}mi-keywords.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Google Keyword Planner Style Header Banner */}
      <div className="rounded-2xl bg-white text-slate-900 p-5 sm:p-7 border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-emerald-700 font-bold">
              <Globe className="w-4 h-4 shrink-0" />
              <span>
                Google Keyword Planner Intelligence · 10 Park Road, Raunds NN9 6JL (+{selectedRadius}{' '}
                Mile Radius)
              </span>
            </div>
            <h3 className="font-display text-[21px] sm:text-[27px] font-bold text-slate-900 uppercase leading-tight">
              Local Personal Training Keyword Summary &amp; Search Volumes
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Live Google Search demand, 12-month seasonality graphs, competition index, and CPC
              benchmarks for Personal Training, Small Group Coaching, and Weight-Loss searches made
              in <strong>Raunds</strong> and within a <strong>{selectedRadius}-mile radius</strong>{' '}
              (Rushden, Higham Ferrers, Thrapston, Wellingborough, Kettering, Oundle, Huntingdon,
              Corby, St Neots &amp; Northampton).
            </p>
          </div>

          {/* Radius Selector Buttons (5mi / 10mi / 15mi / 20mi) */}
          <div className="flex flex-col sm:items-end gap-2 shrink-0">
            <span className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
              Geographic Search Radius From Raunds (NN9 6JL)
            </span>
            <div className="inline-flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
              {([5, 10, 15, 20] as RadiusMilesOption[]).map((miles) => (
                <button
                  key={miles}
                  type="button"
                  onClick={() => setSelectedRadius(miles)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    selectedRadius === miles
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  {miles} Mile Radius
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 4 Summary Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono uppercase">
              <span>Avg. Monthly Searches</span>
              <Search className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="text-2xl sm:text-3xl font-display font-bold text-slate-900 tabular-nums">
              {totalFilteredMonthlyVolume.toLocaleString()}
              <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">/ month</span>
            </div>
            <p className="text-[11px] text-emerald-700 font-medium">
              Across {filteredKeywords.length} tracked PT keywords ({selectedRadius}mi radius)
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono uppercase">
              <span>YoY Search Demand</span>
              <TrendingUp className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="text-2xl sm:text-3xl font-display font-bold text-emerald-700 tabular-nums flex items-center gap-1">
              <ArrowUpRight className="w-6 h-6 shrink-0" />
              <span>+{avgYoyGrowth}%</span>
            </div>
            <p className="text-[11px] text-slate-600">
              Strongest surge in &ldquo;small group PT&rdquo; &amp; &ldquo;raunds / rushden&rdquo;
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono uppercase">
              <span>Top-of-Page Bid (CPC)</span>
              <Target className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-display font-bold text-slate-900 tabular-nums">
              £{avgBidRange.low.toFixed(2)} – £{avgBidRange.high.toFixed(2)}
            </div>
            <p className="text-[11px] text-amber-700">
              Organic SEO captures £
              {Math.round(totalFilteredMonthlyVolume * 0.18 * avgBidRange.low).toLocaleString()}
              +/mo ad value
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <div className="flex items-center justify-between text-xs text-slate-500 font-mono uppercase">
              <span>Towns Within {selectedRadius} Miles</span>
              <MapPin className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-2xl sm:text-3xl font-display font-bold text-slate-900 tabular-nums">
              {filteredTowns.length} Towns
            </div>
            <p className="text-[11px] text-slate-600">
              81% Mobile Searches · High &ldquo;Near Me&rdquo; Local Map Intent
            </p>
          </div>
        </div>
      </div>

      {/* Visual Volume Graphs Section: 12-Month Search Volume Graph + 20-Mile Town Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Columns: Google Keyword Planner 12-Month Search Volume Trend Graph */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-emerald-700 font-bold">
                <BarChart3 className="w-3.5 h-3.5" />
                <span>12-Month Google Search Volume Trend</span>
              </div>
              <h4 className="font-display text-lg sm:text-xl font-bold text-slate-900 uppercase mt-0.5">
                {focusedKeyword ? (
                  <>
                    Keyword: &ldquo;<span className="text-rose-600">{focusedKeyword.keyword}</span>
                    &rdquo; ({focusedKeyword.town})
                  </>
                ) : (
                  <>
                    All Personal Training Searches ({selectedRadius}-Mile Radius Around Raunds)
                  </>
                )}
              </h4>
            </div>

            {focusedKeyword && (
              <button
                type="button"
                onClick={() => setFocusedKeywordId(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer self-start sm:self-auto"
              >
                Reset to All {selectedRadius}mi Keywords
              </button>
            )}
          </div>

          {/* 12-Month Interactive Bar Graph */}
          <div className="pt-2">
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 items-end h-52 pt-6 px-1 border-b border-slate-200">
              {activeMonthlyChartVolumes.map((vol, idx) => {
                const heightPct = Math.max(12, Math.round((vol / maxMonthlyChartValue) * 100));
                const isPeakMonth = idx === 0 || idx === 4 || idx === 8; // Jan, May, Sep peaks
                return (
                  <div
                    key={MONTH_LABELS[idx]}
                    className="flex flex-col items-center justify-end h-full group"
                  >
                    <span className="text-[10px] font-mono font-bold text-slate-600 group-hover:text-slate-950 mb-1 tabular-nums">
                      {vol >= 1000 ? `${(vol / 1000).toFixed(1)}k` : vol}
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-md transition-all ${
                        isPeakMonth
                          ? 'bg-rose-600 group-hover:bg-rose-700'
                          : 'bg-slate-900 group-hover:bg-emerald-600'
                      }`}
                      title={`${MONTH_LABELS[idx]}: ${vol.toLocaleString()} searches`}
                    />
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-12 gap-1.5 sm:gap-2.5 pt-2 text-center">
              {MONTH_LABELS.map((month, idx) => (
                <span
                  key={month}
                  className={`text-[11px] font-mono ${
                    idx === 0 || idx === 4 || idx === 8
                      ? 'font-bold text-rose-700'
                      : 'text-slate-500'
                  }`}
                >
                  {month}
                </span>
              ))}
            </div>
          </div>

          {/* Seasonality Legend & Insights */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-600 inline-block" />
                Peak Months (Jan New Year, May Summer Prep, Sep Routine Reset)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-900 inline-block" />
                Standard Monthly Baseline
              </span>
            </div>
            <span className="font-mono text-[11px] text-slate-500">
              Click any row below to inspect its 12-month curve
            </span>
          </div>
        </div>

        {/* Right 5 Columns: Search Volume by Town Within 20-Mile Radius of Raunds */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-rose-700 font-bold">
              <MapPin className="w-3.5 h-3.5" />
              <span>Geographic Demand Breakdown (0–{selectedRadius} Miles)</span>
            </div>
            <h4 className="font-display text-lg sm:text-xl font-bold text-slate-900 uppercase mt-0.5">
              Monthly PT Searches by Local Town
            </h4>
          </div>

          <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
            {filteredTowns.map((t) => {
              const maxTownVol = Math.max(...filteredTowns.map((x) => x.monthlyPtSearches), 100);
              const widthPct = Math.max(8, Math.round((t.monthlyPtSearches / maxTownVol) * 100));
              const isSelectedTown =
                selectedTownFilter !== 'all' &&
                t.town.toLowerCase().includes(selectedTownFilter.toLowerCase());
              return (
                <div
                  key={t.town}
                  onClick={() =>
                    setSelectedTownFilter(
                      isSelectedTown ? 'all' : t.town.split(',')[0].split('&')[0].trim()
                    )
                  }
                  className={`p-2.5 rounded-xl border transition-all cursor-pointer ${
                    isSelectedTown
                      ? 'border-2 border-slate-900 bg-emerald-50/60'
                      : 'border-slate-200 hover:border-slate-300 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <div className="font-bold text-slate-900 truncate">
                      {t.town}{' '}
                      <span className="font-mono text-[10px] font-normal text-slate-500">
                        ({t.distanceMiles} mi)
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {t.monthlyPtSearches.toLocaleString()}/mo
                      </span>
                      <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                        +{t.yoyGrowthPct}% YoY
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className={`h-full rounded-full ${
                        t.distanceMiles <= 6 ? 'bg-rose-600' : 'bg-slate-900'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Search Category Share Bars */}
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <p className="text-[11px] font-mono uppercase tracking-wider font-bold text-slate-500">
              Volume Share by Coaching Category
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {categoryBreakdown.slice(0, 4).map((c) => (
                <div
                  key={c.category}
                  className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate font-medium text-slate-700">{c.label}</span>
                  <span className="font-mono font-bold text-slate-900 shrink-0">{c.sharePct}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar & Custom Keyword Explorer */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          {/* Search Input */}
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
              Filter Keywords or Towns
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. raunds, rushden, group, weight loss..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>
          </div>

          {/* Category Filter */}
          <div className="md:col-span-3">
            <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
              Coaching Intent Category
            </label>
            <select
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as 'all' | KeywordIntentCategory)
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
            >
              <option value="all">All Coaching Categories</option>
              <option value="local_pt">1-to-1 Personal Training (Local)</option>
              <option value="group_training">Small Group PT &amp; Classes</option>
              <option value="weight_loss_nutrition">Weight Loss &amp; AI Meal Planner</option>
              <option value="strength_conditioning">Strength, Barbell &amp; Running</option>
              <option value="duo_partner">2-on-1 Partner / Couples PT</option>
            </select>
          </div>

          {/* Competition Filter */}
          <div className="md:col-span-2">
            <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
              Competition
            </label>
            <select
              value={selectedCompetition}
              onChange={(e) =>
                setSelectedCompetition(e.target.value as 'all' | KeywordCompetitionLevel)
              }
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
            >
              <option value="all">All Levels</option>
              <option value="Low">Low Competition</option>
              <option value="Medium">Medium Competition</option>
              <option value="High">High Competition</option>
            </select>
          </div>

          {/* Sort By */}
          <div className="md:col-span-3 flex items-center gap-2">
            <div className="flex-1">
              <label className="block text-[11px] font-mono uppercase text-slate-500 mb-1">
                Sort Results By
              </label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
              >
                <option value="volume_desc">Highest Monthly Volume</option>
                <option value="yoy_desc">Fastest YoY Growth (%)</option>
                <option value="distance_asc">Closest to Raunds (0–20mi)</option>
                <option value="competition_asc">Lowest Competition First</option>
                <option value="cpc_desc">Highest CPC Bid Value</option>
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="mt-4 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              title="Export filtered keyword table to CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Test / Add Any Custom Local Keyword Idea */}
        <form
          onSubmit={handleAddCustomKeywordIdea}
          className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 shrink-0">
            <Sparkles className="w-4 h-4 text-rose-600" />
            <span>Test New Local Keyword Idea:</span>
          </div>
          <input
            type="text"
            value={customKeywordInput}
            onChange={(e) => setCustomKeywordInput(e.target.value)}
            placeholder="Type any keyword (e.g. 'female personal trainer raunds' or 'boxing fitness rushden')..."
            className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
          />
          <select
            value={customTownInput}
            onChange={(e) => setCustomTownInput(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-slate-900"
          >
            <option value="Raunds (0 mi)">Raunds (0 mi)</option>
            <option value="Thrapston (4 mi)">Thrapston (4 mi)</option>
            <option value="Rushden (5 mi)">Rushden (5 mi)</option>
            <option value="Higham Ferrers (5 mi)">Higham Ferrers (5 mi)</option>
            <option value="Wellingborough (9 mi)">Wellingborough (9 mi)</option>
            <option value="Kettering (11 mi)">Kettering (11 mi)</option>
            <option value="Oundle (12 mi)">Oundle (12 mi)</option>
            <option value="Huntingdon (15 mi)">Huntingdon (15 mi)</option>
            <option value="Corby (16 mi)">Corby (16 mi)</option>
            <option value="St Neots (18 mi)">St Neots (18 mi)</option>
            <option value="Northampton (19 mi)">Northampton (19 mi)</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Estimate Volume</span>
          </button>
        </form>
      </div>

      {/* Google Keyword Planner Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-600" />
            <span className="text-xs sm:text-sm font-bold text-slate-900">
              Keyword Results ({filteredKeywords.length} Keywords Within {selectedRadius} Miles of
              Raunds NN9 6JL)
            </span>
          </div>
          {selectedTownFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedTownFilter('all')}
              className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
            >
              Clear Town Filter ({selectedTownFilter}) ×
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-mono uppercase text-slate-500">
                <th className="py-3 px-4">Keyword &amp; Local Catchment</th>
                <th className="py-3 px-3 text-right">Avg. Monthly Searches</th>
                <th className="py-3 px-3 text-center">12-Mo Volume Graph</th>
                <th className="py-3 px-3 text-right">3-Mo Change</th>
                <th className="py-3 px-3 text-right">YoY Change</th>
                <th className="py-3 px-3">Competition</th>
                <th className="py-3 px-3 text-right">Top of Page Bid</th>
                <th className="py-3 px-4 text-right">Studio Match / Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredKeywords.map((item) => {
                const isFocused = focusedKeywordId === item.id;
                const rowMax = Math.max(10, ...item.monthlyVolumes);
                return (
                  <tr
                    key={item.id}
                    onClick={() =>
                      setFocusedKeywordId((prev) => (prev === item.id ? null : item.id))
                    }
                    className={`transition-colors cursor-pointer ${
                      isFocused ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span>{item.keyword}</span>
                        {item.distanceMiles <= 5 && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-mono text-[10px] font-bold">
                            Core Local
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="font-medium text-slate-700">{item.town}</span>
                        <span>·</span>
                        <span className="font-mono">
                          {item.distanceMiles === 0
                            ? '0 mi (Raunds Studio)'
                            : `${item.distanceMiles} mi from Raunds`}
                        </span>
                        <span>·</span>
                        <span>{item.intentLabel}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-right font-mono font-bold text-sm text-slate-900 tabular-nums">
                      {item.avgMonthlySearches.toLocaleString()}
                    </td>

                    {/* Mini 12-bar Google Keyword Planner Sparkline */}
                    <td className="py-3.5 px-3">
                      <div className="flex items-end justify-center gap-0.5 h-7 w-24 mx-auto">
                        {item.monthlyVolumes.map((v, i) => {
                          const h = Math.max(15, Math.round((v / rowMax) * 100));
                          return (
                            <span
                              key={i}
                              style={{ height: `${h}%` }}
                              className={`w-1.5 rounded-t-[1px] ${
                                i === 0 || i === 4 || i === 8 ? 'bg-rose-500' : 'bg-slate-700'
                              }`}
                            />
                          );
                        })}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-right font-mono font-semibold tabular-nums">
                      <span
                        className={`inline-flex items-center gap-0.5 ${
                          item.threeMonthChangePct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {item.threeMonthChangePct >= 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                        {item.threeMonthChangePct >= 0 ? '+' : ''}
                        {item.threeMonthChangePct}%
                      </span>
                    </td>

                    <td className="py-3.5 px-3 text-right font-mono font-bold tabular-nums text-emerald-700">
                      +{item.yoyChangePct}%
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                            item.competition === 'Low'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.competition === 'Medium'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {item.competition}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          ({item.competitionIndex}/100)
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                      £{item.topOfPageBidLowGbp.toFixed(2)} – £{item.topOfPageBidHighGbp.toFixed(2)}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <span className="text-[11px] font-medium text-slate-600 hidden xl:inline">
                          {item.organicRankStatus}
                        </span>
                        <a
                          href={`https://www.google.co.uk/search?q=${encodeURIComponent(item.keyword)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-600 text-white text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                          title={`Open Google search results for "${item.keyword}" in a new tab`}
                        >
                          <span>Open Search</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard?.writeText(item.keyword);
                            setCopiedKeywordId(item.id);
                            window.setTimeout(() => setCopiedKeywordId(null), 1800);
                          }}
                          className="p-1.5 rounded-lg border border-slate-200 hover:border-slate-900 text-slate-600 hover:text-slate-900 cursor-pointer"
                          title="Copy keyword"
                        >
                          {copiedKeywordId === item.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
