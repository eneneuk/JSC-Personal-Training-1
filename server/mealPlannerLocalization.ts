export type MeatQualityTier = 'standard' | 'butcher_choice' | 'premium_artisan';

export interface RegionalSupermarketProfile {
  storeName: string;
  storeTier:
    | 'Value Discounter'
    | 'Big Four Supermarket'
    | 'Local Superstore'
    | 'Fresh Market & Independent'
    | 'Clubcard / Premium Grocer';
  multiplier: number;
  defaultBranchPrefix: string;
  distanceNote: string;
  highlightStrengths: string;
  stockedProduceAssumptions: string[];
}

export interface ResolvedLocationProfile {
  locationQuery: string;
  displayLabel: string;
  city: string;
  region: string;
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  fxPerGbp: number;
  latitude?: number;
  longitude?: number;
  isDefaultLocation: boolean;
  supermarkets: RegionalSupermarketProfile[];
  produceAssumptions: string[];
  localStoreSearchContextHint: string;
}

export const MEAT_QUALITY_MULTIPLIER: Record<MeatQualityTier, number> = {
  standard: 1.0,
  butcher_choice: 1.32,
  premium_artisan: 1.68,
};

export const MEAT_QUALITY_LABELS: Record<MeatQualityTier, string> = {
  standard: 'Value & Everyday Cuts',
  butcher_choice: "Butcher's Choice (Free-Range & Grass-Fed)",
  premium_artisan: 'Premium Artisan (Organic, Dry-Aged & Pasture-Raised)',
};

export function normaliseMeatQualityTier(raw?: unknown): MeatQualityTier {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'butcher_choice' || val === 'grass_fed' || val === 'free_range') {
    return 'butcher_choice';
  }
  if (val === 'premium_artisan' || val === 'premium' || val === 'organic') {
    return 'premium_artisan';
  }
  return 'standard';
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function formatMoneyText(amount: number, currencySymbol: string): string {
  return `${currencySymbol}${(Number.isFinite(amount) ? amount : 0).toFixed(2)}`;
}

interface CountryGroceryTemplate {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  fxPerGbp: number;
  defaultCity: string;
  defaultRegion: string;
  supermarkets: RegionalSupermarketProfile[];
  produceAssumptions: string[];
  localStoreSearchContextHint: string;
}

const COUNTRY_TEMPLATES: Record<string, CountryGroceryTemplate> = {
  GB: {
    countryCode: 'GB',
    countryName: 'United Kingdom',
    currencyCode: 'GBP',
    currencySymbol: '£',
    fxPerGbp: 1.0,
    defaultCity: 'Rushden',
    defaultRegion: 'Northamptonshire',
    supermarkets: [
      {
        storeName: 'Aldi',
        storeTier: 'Value Discounter',
        multiplier: 0.89,
        defaultBranchPrefix: 'Aldi Superstore',
        distanceNote: '~1.1 miles',
        highlightStrengths: 'Lowest fresh meat saver packs, rolled oats, tinned legumes & root veg',
        stockedProduceAssumptions: [
          'British Maris Piper potatoes & Braeburn apples',
          'Red Tractor British poultry & lean beef mince packs',
          'Everyday Essentials tinned tomatoes, chickpeas & wholegrains',
        ],
      },
      {
        storeName: 'Lidl',
        storeTier: 'Value Discounter',
        multiplier: 0.91,
        defaultBranchPrefix: 'Lidl Superstore',
        distanceNote: '~1.4 miles',
        highlightStrengths: 'Cheapest 0% Greek-style yoghurt, bakery loaves, spices & fresh peppers',
        stockedProduceAssumptions: [
          'Oaklands fresh seasonal greens & forest berries',
          'Milbona high-protein 0% Greek-style yoghurt',
          'Birchwood Farm British chicken & lean pork medallions',
        ],
      },
      {
        storeName: 'Asda',
        storeTier: 'Big Four Supermarket',
        multiplier: 0.96,
        defaultBranchPrefix: 'Asda Superstore',
        distanceNote: '~1.8 miles',
        highlightStrengths: 'Just Essentials bulk rice, world-food curry spices & frozen berry bags',
        stockedProduceAssumptions: [
          'Just Essentials British potatoes, onions & broccoli',
          'World-food bulk basmati rice, lentils & spice jars',
          'Asda Extra Special grass-fed steaks & fresh salmon fillets',
        ],
      },
      {
        storeName: 'Tesco',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.0,
        defaultBranchPrefix: 'Tesco Extra / Superstore',
        distanceNote: '~1.6 miles',
        highlightStrengths: 'Aldi Price Match staples + Clubcard multi-buy savings on tofu & fish',
        stockedProduceAssumptions: [
          'Tesco Rosedene Farms apples & British washed potatoes',
          'Tesco Finest free-range & grass-fed meat counter',
          'Clubcard multibuy chilled fish, king prawns & plant proteins',
        ],
      },
      {
        storeName: 'Morrisons',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.04,
        defaultBranchPrefix: 'Morrisons Superstore',
        distanceNote: '~2.7 miles',
        highlightStrengths: 'Market Street butcher counter & bulk fresh British vegetables',
        stockedProduceAssumptions: [
          'Market Street fresh counter meats, lamb & Atlantic fish',
          'British-sourced seasonal greens & salad punnets',
        ],
      },
      {
        storeName: "Sainsbury's",
        storeTier: 'Big Four Supermarket',
        multiplier: 1.07,
        defaultBranchPrefix: "Sainsbury's Superstore",
        distanceNote: '~2.9 miles',
        highlightStrengths: 'Nectar prices on specialist gluten-free, plant-based & Mediterranean lines',
        stockedProduceAssumptions: [
          'SO Organic & Taste the Difference free-range cuts',
          'Nectar-discounted wholewheat wraps, tofu & quinoa',
        ],
      },
    ],
    produceAssumptions: [
      'British Maris Piper potatoes, Braeburn eating apples, Scottish rolled oats & Red Tractor poultry.',
      'Chilled & frozen Atlantic salmon, wild cod fillets, and British 5% lean beef mince stocked nationwide.',
    ],
    localStoreSearchContextHint: 'Aldi, Lidl, Asda, Tesco, Morrisons, Sainsbury\'s',
  },
  AU: {
    countryCode: 'AU',
    countryName: 'Australia',
    currencyCode: 'AUD',
    currencySymbol: 'A$',
    fxPerGbp: 1.98,
    defaultCity: 'Sydney',
    defaultRegion: 'New South Wales',
    supermarkets: [
      {
        storeName: 'ALDI Australia',
        storeTier: 'Value Discounter',
        multiplier: 0.87,
        defaultBranchPrefix: 'ALDI Supermarket',
        distanceNote: '~1.4 km',
        highlightStrengths: 'Lowest everyday prices on 100% Australian beef, chicken, oats & Greek yoghurt',
        stockedProduceAssumptions: [
          'Broad Oak Farms Australian RSPCA Approved chicken & Jigsaw grass-fed beef',
          'Market Fresh Australian washed Sebago potatoes & Queensland Cavendish bananas',
          'Brooklea high-protein natural yoghurt & Oh So Natural rolled oats',
        ],
      },
      {
        storeName: 'Woolworths',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.0,
        defaultBranchPrefix: 'Woolworths Supermarket',
        distanceNote: '~1.1 km',
        highlightStrengths: 'Odd Bunch discounted seasonal veg, RSPCA Approved chicken & Tassal salmon specials',
        stockedProduceAssumptions: [
          'Woolworths RSPCA Approved & Macro Free-Range / Organic poultry',
          'Australian Sebago brushed potatoes, Pink Lady apples & Odd Bunch seasonal veg',
          'Tassal & Huon Tasmanian Atlantic salmon, Australian Barramundi & Banana prawns',
        ],
      },
      {
        storeName: 'Coles',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.01,
        defaultBranchPrefix: 'Coles Supermarket',
        distanceNote: '~1.3 km',
        highlightStrengths: 'Weekly half-price pantry specials, Coles Graze grass-fed beef & Australian seafood',
        stockedProduceAssumptions: [
          'Coles Graze Grass-Fed beef, Coles Finest dry-aged steaks & RSPCA Approved poultry',
          'I\'m Perfect discounted produce bags, baby spinach & Truss cherry tomatoes',
          'Australian-grown Uncle Tobys / Coles oats, legumes & Chobani high-protein yoghurt',
        ],
      },
      {
        storeName: 'Harris Farm Markets',
        storeTier: 'Fresh Market & Independent',
        multiplier: 1.08,
        defaultBranchPrefix: 'Harris Farm Markets',
        distanceNote: '~2.2 km',
        highlightStrengths: 'Imperfect Picks fresh market produce, specialist fishmonger & grass-fed NSW butcher cuts',
        stockedProduceAssumptions: [
          'Imperfect Picks NSW seasonal vegetables, herbs & orchard fruit',
          'Cape Grim Tasmanian grass-fed beef & pasture-raised free-range pork/lamb',
          'Fresh local Barramundi, Sydney seafood & Blue Swimmer crab meat',
        ],
      },
      {
        storeName: 'IGA',
        storeTier: 'Local Superstore',
        multiplier: 1.11,
        defaultBranchPrefix: 'IGA Local Grocer',
        distanceNote: '~0.9 km',
        highlightStrengths: 'Convenient neighbourhood top-ups & Australian artisan smallgoods/dairy',
        stockedProduceAssumptions: [
          'Locally sourced Australian milk, free-range eggs & fresh sourdough',
          'Community Essentials staples, spices & fresh Queensland bananas',
        ],
      },
    ],
    produceAssumptions: [
      'Stocked produce tailored to Australian grocers: Australian Sebago/Washed potatoes, Pink Lady apples, Queensland Cavendish bananas & Uncle Tobys-style rolled oats.',
      'Proteins tailored to Australian shelves: RSPCA Approved chicken, Grass-Fed Australian beef/lamb, Tasmanian Atlantic salmon, Wild Barramundi/Flathead & Australian King/Banana prawns.',
    ],
    localStoreSearchContextHint: 'ALDI Australia, Woolworths, Coles, Harris Farm Markets, IGA',
  },
  NZ: {
    countryCode: 'NZ',
    countryName: 'New Zealand',
    currencyCode: 'NZD',
    currencySymbol: 'NZ$',
    fxPerGbp: 2.15,
    defaultCity: 'Auckland',
    defaultRegion: 'Auckland',
    supermarkets: [
      {
        storeName: "PAK'nSAVE",
        storeTier: 'Value Discounter',
        multiplier: 0.88,
        defaultBranchPrefix: "PAK'nSAVE",
        distanceNote: '~2.1 km',
        highlightStrengths: 'Lowest everyday warehouse supermarket pricing across meat, dairy & bulk grains',
        stockedProduceAssumptions: [
          'NZ Agria / Nadine potatoes & Royal Gala apples',
          'NZ grass-fed beef mince & Waitoa / Tegel free-range poultry',
        ],
      },
      {
        storeName: 'Woolworths NZ',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.0,
        defaultBranchPrefix: 'Woolworths NZ',
        distanceNote: '~1.4 km',
        highlightStrengths: 'Everyday Rewards club specials, NZ King Salmon & fresh seasonal produce',
        stockedProduceAssumptions: [
          'NZ Greenshell mussels, Hoki/Snapper fillets & Marlborough King salmon',
          'Countdown/Woolworths Macro organic grains & Anchor high-protein dairy',
        ],
      },
      {
        storeName: 'New World',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.05,
        defaultBranchPrefix: 'New World',
        distanceNote: '~1.8 km',
        highlightStrengths: 'In-store butchery, fresh NZ lamb & Clubcard weekly produce offers',
        stockedProduceAssumptions: [
          'Silver Fern Farms grass-fed steaks & pasture-raised lamb',
          'Artisan bakery sourdough & fresh Hawke’s Bay apples',
        ],
      },
      {
        storeName: 'Four Square',
        storeTier: 'Local Superstore',
        multiplier: 1.12,
        defaultBranchPrefix: 'Four Square',
        distanceNote: '~0.9 km',
        highlightStrengths: 'Convenient local fresh dairy, eggs, produce & storecupboard staples',
        stockedProduceAssumptions: [
          'Pams wholefoods, local free-range eggs & fresh greens',
        ],
      },
    ],
    produceAssumptions: [
      'Stocked produce tailored to New Zealand supermarkets: NZ Agria potatoes, Royal Gala apples, Harraways-style rolled oats.',
      'Proteins tailored to NZ grocers: NZ grass-fed beef & lamb, Tegel/Waitoa poultry, Hoki/Snapper fillets & NZ Greenshell mussels.',
    ],
    localStoreSearchContextHint: "PAK'nSAVE, Woolworths NZ, New World, Four Square",
  },
  US: {
    countryCode: 'US',
    countryName: 'United States',
    currencyCode: 'USD',
    currencySymbol: '$',
    fxPerGbp: 1.28,
    defaultCity: 'New York',
    defaultRegion: 'NY',
    supermarkets: [
      {
        storeName: 'ALDI US',
        storeTier: 'Value Discounter',
        multiplier: 0.87,
        defaultBranchPrefix: 'ALDI',
        distanceNote: '~1.3 mi',
        highlightStrengths: 'Lowest prices on grass-fed ground beef, organic oats, produce & eggs',
        stockedProduceAssumptions: [
          'Simply Nature organic grains, Russet & Yukon Gold potatoes, Honeycrisp apples',
          'Never Any! antibiotic-free chicken & 93/7 lean ground beef',
        ],
      },
      {
        storeName: 'Walmart',
        storeTier: 'Big Four Supermarket',
        multiplier: 0.93,
        defaultBranchPrefix: 'Walmart Supercenter',
        distanceNote: '~2.1 mi',
        highlightStrengths: 'Everyday value bulk chicken packs, rice, frozen berries & Great Value staples',
        stockedProduceAssumptions: [
          'Bulk family-pack chicken breasts, frozen Wild Alaskan cod & brown rice',
          'Marketside pre-washed baby spinach, bell peppers & eggs',
        ],
      },
      {
        storeName: "Trader Joe's",
        storeTier: 'Local Superstore',
        multiplier: 0.99,
        defaultBranchPrefix: "Trader Joe's",
        distanceNote: '~1.6 mi',
        highlightStrengths: 'Popular frozen wild salmon, pasture-raised eggs, spice blends & marinated proteins',
        stockedProduceAssumptions: [
          'Frozen wild-caught salmon, Argentine red shrimp & sprouted organic tofu',
          'Wholewheat tortillas, sourdough & non-fat Greek yoghurt',
        ],
      },
      {
        storeName: 'Kroger / Ralphs',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.02,
        defaultBranchPrefix: 'Kroger Fresh Market',
        distanceNote: '~1.9 mi',
        highlightStrengths: 'Simple Truth Natural/Organic range & weekly digital loyalty meat specials',
        stockedProduceAssumptions: [
          'Simple Truth free-range chicken & grass-fed beef steaks',
          'Fresh Atlantic & Sockeye salmon fillets, seasonal apples & broccoli',
        ],
      },
      {
        storeName: 'Whole Foods Market',
        storeTier: 'Clubcard / Premium Grocer',
        multiplier: 1.22,
        defaultBranchPrefix: 'Whole Foods Market',
        distanceNote: '~2.4 mi',
        highlightStrengths: '365 Value pantry staples + Step-rated animal-welfare butcher & wild fishmonger',
        stockedProduceAssumptions: [
          'GAP Step 3+ pasture-raised poultry, organic dry-aged beef & wild-caught fish',
          '365 Organic oats, tinned beans & fresh organic produce',
        ],
      },
    ],
    produceAssumptions: [
      'Stocked produce tailored to US supermarkets: Russet / Yukon Gold potatoes, Honeycrisp apples, Chiquita/Fairtrade bananas & old-fashioned rolled oats.',
      'Proteins tailored to US shelves: 93/7 extra-lean ground beef, USDA Choice/Prime steaks, Atlantic & Wild Alaskan seafood.',
    ],
    localStoreSearchContextHint: "ALDI US, Walmart, Trader Joe's, Kroger, Whole Foods Market",
  },
  CA: {
    countryCode: 'CA',
    countryName: 'Canada',
    currencyCode: 'CAD',
    currencySymbol: 'C$',
    fxPerGbp: 1.78,
    defaultCity: 'Toronto',
    defaultRegion: 'Ontario',
    supermarkets: [
      {
        storeName: 'No Frills',
        storeTier: 'Value Discounter',
        multiplier: 0.89,
        defaultBranchPrefix: 'No Frills',
        distanceNote: '~1.4 km',
        highlightStrengths: 'Lowest everyday Canadian discount pricing on produce, oats & lean poultry',
        stockedProduceAssumptions: [
          'Naturally Imperfect potatoes & Ontario apples',
          'No Name bulk rice, oats & extra-lean ground beef',
        ],
      },
      {
        storeName: 'Walmart Canada',
        storeTier: 'Big Four Supermarket',
        multiplier: 0.94,
        defaultBranchPrefix: 'Walmart Supercentre',
        distanceNote: '~2.2 km',
        highlightStrengths: 'Rollback specials on chicken packs, frozen Pacific fish & pantry tins',
        stockedProduceAssumptions: [
          'Canadian grain-fed chicken, frozen Pacific salmon & Great Value yoghurt',
        ],
      },
      {
        storeName: 'Loblaws',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.05,
        defaultBranchPrefix: 'Loblaws',
        distanceNote: '~1.7 km',
        highlightStrengths: 'PC Free From free-range meats, fresh fish counter & PC Optimum points',
        stockedProduceAssumptions: [
          'PC Free From grass-fed beef & free-range chicken breast',
          'Wild Pacific salmon, Yukon Gold potatoes & PC Organics produce',
        ],
      },
      {
        storeName: 'Metro',
        storeTier: 'Local Superstore',
        multiplier: 1.07,
        defaultBranchPrefix: 'Metro',
        distanceNote: '~1.5 km',
        highlightStrengths: 'Irresistibles local produce, custom butcher cuts & bakery sourdough',
        stockedProduceAssumptions: [
          'Canadian AAA butcher steaks & locally grown greens',
        ],
      },
    ],
    produceAssumptions: [
      'Stocked produce tailored to Canadian stores: Canadian Yukon Gold potatoes, Ontario/BC Honeycrisp apples & Canadian rolled oats.',
      'Proteins tailored to Canadian shelves: Canadian grain-fed chicken, extra-lean ground beef & wild Pacific salmon/cod.',
    ],
    localStoreSearchContextHint: 'No Frills, Walmart Canada, Loblaws, Metro, Sobeys',
  },
  EU: {
    countryCode: 'EU',
    countryName: 'Europe / Ireland',
    currencyCode: 'EUR',
    currencySymbol: '€',
    fxPerGbp: 1.18,
    defaultCity: 'Dublin',
    defaultRegion: 'Leinster',
    supermarkets: [
      {
        storeName: 'Aldi',
        storeTier: 'Value Discounter',
        multiplier: 0.89,
        defaultBranchPrefix: 'Aldi',
        distanceNote: '~1.3 km',
        highlightStrengths: 'Everyday low prices on EU quality-assured poultry, beef, oats & fresh greens',
        stockedProduceAssumptions: [
          'Rooster/Charlotte potatoes, seasonal EU apples & rolled oats',
          'Grass-fed EU beef & free-range poultry packs',
        ],
      },
      {
        storeName: 'Lidl',
        storeTier: 'Value Discounter',
        multiplier: 0.91,
        defaultBranchPrefix: 'Lidl',
        distanceNote: '~1.5 km',
        highlightStrengths: 'High-protein Greek yoghurt, fresh sourdough bakery & weekly veg super-savers',
        stockedProduceAssumptions: [
          'Fresh bell peppers, spinach, berries & EU salmon fillets',
        ],
      },
      {
        storeName: 'Carrefour / Dunnes',
        storeTier: 'Big Four Supermarket',
        multiplier: 1.02,
        defaultBranchPrefix: 'Supermarket',
        distanceNote: '~1.9 km',
        highlightStrengths: 'Wide selection of organic meats, Mediterranean storecupboard & seafood',
        stockedProduceAssumptions: [
          'Organic free-range meats, fresh Mediterranean fish & specialty grains',
        ],
      },
      {
        storeName: 'SuperValu / Metro Grocer',
        storeTier: 'Local Superstore',
        multiplier: 1.07,
        defaultBranchPrefix: 'Local Market',
        distanceNote: '~1.2 km',
        highlightStrengths: 'In-store artisan butcher, local dairy & seasonal regional vegetables',
        stockedProduceAssumptions: [
          'Pasture-raised grass-fed cuts & local bakery sourdough',
        ],
      },
    ],
    produceAssumptions: [
      'Stocked produce tailored to European grocers: Rooster/Yukon potatoes, crisp EU eating apples & continental wholegrains.',
      'Proteins tailored to European shelves: pasture-raised beef/lamb, free-range chicken & wild Atlantic seafood.',
    ],
    localStoreSearchContextHint: 'Aldi, Lidl, Carrefour, Dunnes Stores, SuperValu, Tesco',
  },
};

const LOCATION_CACHE = new Map<string, ResolvedLocationProfile>();

function buildResolvedProfile(
  tpl: CountryGroceryTemplate,
  overrides: {
    locationQuery: string;
    city?: string;
    region?: string;
    countryCode?: string;
    countryName?: string;
    latitude?: number;
    longitude?: number;
    isDefaultLocation?: boolean;
  }
): ResolvedLocationProfile {
  const city = (overrides.city || tpl.defaultCity).trim();
  const region = (overrides.region || tpl.defaultRegion).trim();
  const countryName = (overrides.countryName || tpl.countryName).trim();
  const parts = [city, region && region.toLowerCase() !== city.toLowerCase() ? region : '', countryName].filter(
    Boolean
  );
  const displayLabel = parts.join(', ');

  return {
    locationQuery: overrides.locationQuery || displayLabel,
    displayLabel,
    city,
    region,
    countryCode: overrides.countryCode || tpl.countryCode,
    countryName,
    currencyCode: tpl.currencyCode,
    currencySymbol: tpl.currencySymbol,
    fxPerGbp: tpl.fxPerGbp,
    latitude: overrides.latitude,
    longitude: overrides.longitude,
    isDefaultLocation: Boolean(overrides.isDefaultLocation),
    supermarkets: tpl.supermarkets.map((s) => ({
      ...s,
      defaultBranchPrefix: `${s.defaultBranchPrefix} (${city})`,
    })),
    produceAssumptions: tpl.produceAssumptions,
    localStoreSearchContextHint: tpl.localStoreSearchContextHint,
  };
}

function matchByCoordinatesBoundingBox(
  latitude: number,
  longitude: number
): ResolvedLocationProfile | null {
  // Sydney Metro & Greater Sydney
  if (latitude >= -34.2 && latitude <= -33.4 && longitude >= 150.5 && longitude <= 151.45) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: 'Sydney, NSW, Australia',
      city: 'Sydney',
      region: 'New South Wales',
      latitude,
      longitude,
    });
  }
  // Melbourne
  if (latitude >= -38.1 && latitude <= -37.5 && longitude >= 144.5 && longitude <= 145.5) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: 'Melbourne, VIC, Australia',
      city: 'Melbourne',
      region: 'Victoria',
      latitude,
      longitude,
    });
  }
  // Brisbane / Gold Coast
  if (latitude >= -28.2 && latitude <= -27.1 && longitude >= 152.7 && longitude <= 153.6) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: 'Brisbane, QLD, Australia',
      city: 'Brisbane',
      region: 'Queensland',
      latitude,
      longitude,
    });
  }
  // Greater Australia
  if (latitude >= -44 && latitude <= -10 && longitude >= 112 && longitude <= 154) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: 'Australia',
      city: 'Australia',
      region: '',
      latitude,
      longitude,
    });
  }
  // New Zealand
  if (latitude >= -47.5 && latitude <= -34 && longitude >= 166 && longitude <= 179) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.NZ, {
      locationQuery: 'New Zealand',
      city: latitude > -37.2 ? 'Auckland' : 'Wellington',
      region: '',
      latitude,
      longitude,
    });
  }
  // UK
  if (latitude >= 49.8 && latitude <= 60.9 && longitude >= -8.6 && longitude <= 1.8) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.GB, {
      locationQuery: 'United Kingdom',
      city: 'Local UK Area',
      region: '',
      latitude,
      longitude,
    });
  }
  return null;
}

function matchByDeterministicQuery(query: string): ResolvedLocationProfile | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;

  // Australian cities & Sydney suburbs/postcodes
  if (
    /\b(sydney|bondi|parramatta|surry hills|manly|chatswood|newtown|maroubra|cronulla|randwick|marrickville|penrith|liverpool nsw|north sydney|pyrmont|glebe|nsw|new south wales)\b/.test(
      q
    ) ||
    /\bau\b/.test(q) && /\bsydney\b/.test(q)
  ) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: query.trim(),
      city: 'Sydney',
      region: 'New South Wales',
    });
  }
  if (/\b(melbourne|victoria|fitzroy|st kilda|southbank|geelong)\b/.test(q)) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: query.trim(),
      city: 'Melbourne',
      region: 'Victoria',
    });
  }
  if (/\b(brisbane|queensland|gold coast|sunshine coast)\b/.test(q)) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: query.trim(),
      city: q.includes('gold coast') ? 'Gold Coast' : 'Brisbane',
      region: 'Queensland',
    });
  }
  if (/\b(perth|fremantle|western australia)\b/.test(q)) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: query.trim(),
      city: 'Perth',
      region: 'Western Australia',
    });
  }
  if (/\b(adelaide|south australia|canberra|act|hobart|tasmania|darwin|australia)\b/.test(q)) {
    const cityLabel = q.includes('adelaide')
      ? 'Adelaide'
      : q.includes('canberra')
        ? 'Canberra'
        : q.includes('hobart')
          ? 'Hobart'
          : q.includes('darwin')
            ? 'Darwin'
            : 'Sydney';
    return buildResolvedProfile(COUNTRY_TEMPLATES.AU, {
      locationQuery: query.trim(),
      city: cityLabel,
      region: 'Australia',
    });
  }

  // New Zealand
  if (/\b(auckland|wellington|christchurch|queenstown|dunedin|new zealand)\b/.test(q)) {
    const cityLabel = q.includes('wellington')
      ? 'Wellington'
      : q.includes('christchurch')
        ? 'Christchurch'
        : 'Auckland';
    return buildResolvedProfile(COUNTRY_TEMPLATES.NZ, {
      locationQuery: query.trim(),
      city: cityLabel,
      region: 'New Zealand',
    });
  }

  // Canada
  if (/\b(toronto|vancouver|montreal|calgary|ottawa|edmonton|canada)\b/.test(q)) {
    const cityLabel = q.includes('vancouver')
      ? 'Vancouver'
      : q.includes('montreal')
        ? 'Montreal'
        : q.includes('calgary')
          ? 'Calgary'
          : 'Toronto';
    return buildResolvedProfile(COUNTRY_TEMPLATES.CA, {
      locationQuery: query.trim(),
      city: cityLabel,
      region: 'Canada',
    });
  }

  // USA
  if (
    /\b(new york|nyc|manhattan|brooklyn|los angeles|chicago|austin|miami|seattle|san francisco|boston|denver|atlanta|united states|usa)\b/.test(
      q
    )
  ) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.US, {
      locationQuery: query.trim(),
      city: query.split(',')[0]?.trim() || 'New York',
      region: 'United States',
    });
  }

  // Europe / Ireland
  if (/\b(dublin|cork|galway|ireland|paris|berlin|munich|madrid|barcelona|rome|milan|amsterdam|lisbon|vienna)\b/.test(q)) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.EU, {
      locationQuery: query.trim(),
      city: query.split(',')[0]?.trim() || 'Dublin',
      region: q.includes('ireland') || q.includes('dublin') ? 'Ireland' : 'Europe',
    });
  }

  // Default Rushden UK check
  if (/\b(rushden|nn10|wellingborough|kettering|northampton|london|manchester|birmingham|leeds|uk|united kingdom)\b/.test(q)) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.GB, {
      locationQuery: query.trim(),
      city: query.split(',')[0]?.trim() || 'Rushden',
      region: 'United Kingdom',
    });
  }

  return null;
}

function templateForCountryCode(countryCode?: string): CountryGroceryTemplate {
  const code = String(countryCode || 'GB').trim().toUpperCase();
  if (code === 'AU') return COUNTRY_TEMPLATES.AU;
  if (code === 'NZ') return COUNTRY_TEMPLATES.NZ;
  if (code === 'US') return COUNTRY_TEMPLATES.US;
  if (code === 'CA') return COUNTRY_TEMPLATES.CA;
  if (
    ['IE', 'FR', 'DE', 'ES', 'IT', 'NL', 'BE', 'PT', 'AT', 'FI', 'GR'].includes(code)
  ) {
    return COUNTRY_TEMPLATES.EU;
  }
  return COUNTRY_TEMPLATES.GB;
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'JSC-PT-Performance-MealPlanner/1.0',
        Accept: 'application/json',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveMealPlannerLocation(input?: {
  latitude?: unknown;
  longitude?: unknown;
  locationQuery?: unknown;
  countryCodeHint?: unknown;
}): Promise<ResolvedLocationProfile> {
  const lat = Number(input?.latitude);
  const lon = Number(input?.longitude);
  const hasCoords =
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180 &&
    !(lat === 0 && lon === 0);

  const rawQuery = String(input?.locationQuery || '').trim();
  const cacheKey = hasCoords
    ? `geo:${lat.toFixed(2)},${lon.toFixed(2)}`
    : `q:${rawQuery.toLowerCase() || 'default_gb'}`;

  const cached = LOCATION_CACHE.get(cacheKey);
  if (cached) {
    return cached;
  }

  // 1. Reverse geocode coordinates when browser geolocation was shared
  if (hasCoords) {
    try {
      const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(lat)
      )}&lon=${encodeURIComponent(String(lon))}&zoom=12&addressdetails=1&accept-language=en`;
      const res = await fetchWithTimeout(nominatimUrl, 2800);
      if (res.ok) {
        const data = (await res.json()) as {
          address?: {
            suburb?: string;
            city_district?: string;
            city?: string;
            town?: string;
            village?: string;
            state?: string;
            postcode?: string;
            country?: string;
            country_code?: string;
          };
        };
        const addr = data?.address;
        if (addr?.country_code) {
          const cc = addr.country_code.toUpperCase();
          const tpl = templateForCountryCode(cc);
          const city =
            addr.city ||
            addr.town ||
            addr.suburb ||
            addr.city_district ||
            addr.village ||
            tpl.defaultCity;
          const region = addr.state || '';
          const postcodePart = addr.postcode ? ` ${addr.postcode}` : '';
          const resolved = buildResolvedProfile(tpl, {
            locationQuery: `${city}${postcodePart}${region ? `, ${region}` : ''}, ${addr.country || tpl.countryName}`,
            city: addr.suburb && addr.city && addr.suburb !== addr.city ? `${addr.suburb}, ${addr.city}` : city,
            region,
            countryCode: cc,
            countryName: addr.country || tpl.countryName,
            latitude: lat,
            longitude: lon,
            isDefaultLocation: false,
          });
          if (LOCATION_CACHE.size < 200) LOCATION_CACHE.set(cacheKey, resolved);
          return resolved;
        }
      }
    } catch {
      // Fall through to UK postcodes.io or geographic bounding boxes
    }

    // Fallback UK Postcodes.io if inside UK box
    if (lat >= 49.8 && lat <= 60.9 && lon >= -8.6 && lon <= 1.8) {
      try {
        const ukRes = await fetchWithTimeout(
          `https://api.postcodes.io/postcodes?lon=${lon}&lat=${lat}&limit=1`,
          2200
        );
        if (ukRes.ok) {
          const ukJson = (await ukRes.json()) as {
            result?: Array<{ admin_district?: string; parish?: string; postcode?: string }>;
          };
          const hit = ukJson?.result?.[0];
          if (hit?.admin_district) {
            const resolved = buildResolvedProfile(COUNTRY_TEMPLATES.GB, {
              locationQuery: `${hit.admin_district} ${hit.postcode || ''}`.trim(),
              city: hit.parish && hit.parish !== hit.admin_district ? `${hit.parish}, ${hit.admin_district}` : hit.admin_district,
              region: 'United Kingdom',
              latitude: lat,
              longitude: lon,
              isDefaultLocation: false,
            });
            if (LOCATION_CACHE.size < 200) LOCATION_CACHE.set(cacheKey, resolved);
            return resolved;
          }
        }
      } catch {
        // Ignore
      }
    }

    const boxMatch = matchByCoordinatesBoundingBox(lat, lon);
    if (boxMatch) {
      if (LOCATION_CACHE.size < 200) LOCATION_CACHE.set(cacheKey, boxMatch);
      return boxMatch;
    }
  }

  // 2. Empty query -> Default UK studio area
  if (!rawQuery) {
    return buildResolvedProfile(COUNTRY_TEMPLATES.GB, {
      locationQuery: 'Rushden NN10 0BW',
      city: 'Rushden',
      region: 'Northamptonshire',
      isDefaultLocation: true,
    });
  }

  // 3. Fast deterministic city/country matcher
  const deterministic = matchByDeterministicQuery(rawQuery);
  if (deterministic) {
    if (LOCATION_CACHE.size < 200) LOCATION_CACHE.set(cacheKey, deterministic);
    return deterministic;
  }

  // 4. UK postcode syntax check -> postcodes.io
  if (/^[A-Z]{1,2}\d[A-Z\d]?\s*\d?[A-Z]{0,2}$/i.test(rawQuery.replace(/\s+/g, ' ').trim())) {
    try {
      const ukRes = await fetchWithTimeout(
        `https://api.postcodes.io/postcodes?q=${encodeURIComponent(rawQuery)}&limit=1`,
        2200
      );
      if (ukRes.ok) {
        const ukJson = (await ukRes.json()) as {
          result?: Array<{ admin_district?: string; parish?: string; postcode?: string }>;
        };
        const hit = ukJson?.result?.[0];
        if (hit?.admin_district) {
          const resolved = buildResolvedProfile(COUNTRY_TEMPLATES.GB, {
            locationQuery: rawQuery,
            city: hit.admin_district,
            region: 'United Kingdom',
          });
          if (LOCATION_CACHE.size < 200) LOCATION_CACHE.set(cacheKey, resolved);
          return resolved;
        }
      }
    } catch {
      // Ignore
    }
  }

  // 5. Global Nominatim forward search for arbitrary towns/cities worldwide
  try {
    const searchUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&accept-language=en&q=${encodeURIComponent(
      rawQuery
    )}`;
    const res = await fetchWithTimeout(searchUrl, 2800);
    if (res.ok) {
      const rows = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        address?: {
          city?: string;
          town?: string;
          village?: string;
          suburb?: string;
          state?: string;
          country?: string;
          country_code?: string;
        };
      }>;
      const hit = rows?.[0];
      const addr = hit?.address;
      if (addr?.country_code) {
        const cc = addr.country_code.toUpperCase();
        const tpl = templateForCountryCode(cc);
        const city =
          addr.city || addr.town || addr.suburb || addr.village || rawQuery.split(',')[0] || tpl.defaultCity;
        const resolved = buildResolvedProfile(tpl, {
          locationQuery: rawQuery,
          city,
          region: addr.state || '',
          countryCode: cc,
          countryName: addr.country || tpl.countryName,
          latitude: hit.lat ? Number(hit.lat) : undefined,
          longitude: hit.lon ? Number(hit.lon) : undefined,
        });
        if (LOCATION_CACHE.size < 200) LOCATION_CACHE.set(cacheKey, resolved);
        return resolved;
      }
    }
  } catch {
    // Fall back gracefully
  }

  // Final fallback using countryCodeHint if given, else UK
  const fallbackTpl = templateForCountryCode(
    input?.countryCodeHint ? String(input.countryCodeHint) : 'GB'
  );
  return buildResolvedProfile(fallbackTpl, {
    locationQuery: rawQuery,
    city: rawQuery.split(',')[0]?.trim() || fallbackTpl.defaultCity,
    region: '',
  });
}

// ============================================================================
// REGIONAL PRODUCE & MEAT CUT QUALITY LOCALIZATION
// ============================================================================

export function applyMeatCutQualityPrefix(
  ingredientName: string,
  tier: MeatQualityTier,
  countryCode: string
): string {
  if (tier === 'standard') {
    if (countryCode === 'AU') {
      return ingredientName
        .replace(/British Chicken Breast Fillets/gi, 'Australian Chicken Breast Fillets')
        .replace(/British 5% Fat Lean Beef Mince/gi, 'Australian 5% Fat Extra-Lean Beef Mince')
        .replace(/Lean British Turkey Breast \/ Mince/gi, 'Australian Lean Turkey Breast / Mince')
        .replace(/Lean British Rump Steak \(trimmed\)/gi, 'Australian Lean Rump Steak (trimmed)')
        .replace(/Lean British Lamb \(Diced \/ Leg \/ Mince\)/gi, 'Australian Lean Lamb (Diced / Leg)')
        .replace(/Atlantic Salmon Fillets \(Frozen Value Pack\)/gi, 'Tasmanian Atlantic Salmon Fillets (Value Pack)')
        .replace(/Wild White Cod \/ Haddock Fillets \(Frozen\)/gi, 'Australian Wild Barramundi / Flathead Fillets')
        .replace(/Raw Peeled King Prawns \(Frozen\)/gi, 'Australian Peeled King Prawns')
        .replace(/British Cooked Rope-Grown Mussels \(Meat\)/gi, 'Australian Black Mussels (Portarlington)')
        .replace(/British White & Brown Crab Meat/gi, 'Australian Blue Swimmer Crab Meat');
    }
    if (countryCode === 'US') {
      return ingredientName
        .replace(/British Chicken Breast Fillets/gi, 'USDA Boneless Skinless Chicken Breast')
        .replace(/British 5% Fat Lean Beef Mince/gi, 'USDA 93/7 Extra-Lean Ground Beef')
        .replace(/Lean British Turkey Breast \/ Mince/gi, '93% Lean Ground Turkey')
        .replace(/Lean British Rump Steak \(trimmed\)/gi, 'USDA Choice Top Sirloin Steak')
        .replace(/Lean British Lamb \(Diced \/ Leg \/ Mince\)/gi, 'Lean Lamb Sirloin / Ground Lamb')
        .replace(/Wild White Cod \/ Haddock Fillets \(Frozen\)/gi, 'Wild Alaskan Cod / Pollock Fillets')
        .replace(/British Cooked Rope-Grown Mussels \(Meat\)/gi, 'Prince Edward Island Steamed Mussels')
        .replace(/British White & Brown Crab Meat/gi, 'Lump Atlantic Crab Meat');
    }
    if (countryCode === 'NZ') {
      return ingredientName
        .replace(/British Chicken Breast Fillets/gi, 'NZ Skinless Chicken Breast Fillets')
        .replace(/British 5% Fat Lean Beef Mince/gi, 'NZ Prime 5% Lean Beef Mince')
        .replace(/Lean British Rump Steak \(trimmed\)/gi, 'NZ Pasture-Raised Rump Steak')
        .replace(/Lean British Lamb \(Diced \/ Leg \/ Mince\)/gi, 'NZ Grass-Fed Lamb Leg / Mince')
        .replace(/Wild White Cod \/ Haddock Fillets \(Frozen\)/gi, 'Wild NZ Hoki / Snapper Fillets')
        .replace(/British Cooked Rope-Grown Mussels \(Meat\)/gi, 'NZ Greenshell Mussels');
    }
    return ingredientName;
  }

  if (tier === 'butcher_choice') {
    const clean = applyMeatCutQualityPrefix(ingredientName, 'standard', countryCode);
    if (/chicken breast/i.test(clean)) {
      return countryCode === 'AU'
        ? 'RSPCA Free-Range Lilydale-Style Chicken Breast Fillets'
        : 'Free-Range Higher-Welfare Chicken Breast Fillets';
    }
    if (/chicken thigh/i.test(clean)) {
      return 'Free-Range Skinless Chicken Thigh Fillets';
    }
    if (/beef mince|ground beef/i.test(clean)) {
      return countryCode === 'AU'
        ? 'Australian Grass-Fed 5% Lean Beef Mince'
        : countryCode === 'US'
          ? 'Grass-Fed 93/7 Lean Ground Beef'
          : 'Grass-Fed 5% Extra-Lean Beef Mince';
    }
    if (/rump steak|sirloin steak|steak/i.test(clean)) {
      return countryCode === 'AU'
        ? 'Australian Grass-Fed Aged Sirloin / Rump Steak'
        : '21-Day Matured Grass-Fed Sirloin / Rump Steak';
    }
    if (/lamb/i.test(clean)) {
      return countryCode === 'AU'
        ? 'Pasture-Raised Australian Lamb Backstrap / Diced Leg'
        : 'Grass-Fed Pasture-Raised Lamb Leg / Loin';
    }
    if (/pork/i.test(clean)) {
      return 'Outdoor-Bred Free-Range Pork Loin Medallions';
    }
    if (/salmon/i.test(clean)) {
      return countryCode === 'AU'
        ? 'Fresh Skin-On Tasmanian Huon Atlantic Salmon Fillets'
        : 'Fresh Responsibly Farmed Scottish Atlantic Salmon Fillets';
    }
    if (/cod|haddock|barramundi|hoki|white fish/i.test(clean)) {
      return countryCode === 'AU'
        ? 'Fresh Wild-Caught Australian Barramundi Fillets'
        : 'Fresh Line-Caught Atlantic Cod Loin Fillets';
    }
    if (/prawn|shrimp/i.test(clean)) {
      return countryCode === 'AU'
        ? 'Fresh Wild-Caught Australian King Prawns'
        : 'MSC Sustainable Extra-Large King Prawns';
    }
    return `Butcher's Choice Free-Range ${clean}`;
  }

  // premium_artisan
  const base = applyMeatCutQualityPrefix(ingredientName, 'standard', countryCode);
  if (/chicken breast/i.test(base)) {
    return countryCode === 'AU'
      ? 'Certified Organic Pasture-Raised Chicken Breast Fillets'
      : 'Certified Organic Free-Range Chicken Breast Fillets';
  }
  if (/chicken thigh/i.test(base)) {
    return 'Certified Organic Pasture-Raised Chicken Thigh Fillets';
  }
  if (/beef mince|ground beef/i.test(base)) {
    return 'Certified Organic 100% Grass-Fed Lean Beef Mince';
  }
  if (/rump steak|sirloin steak|steak/i.test(base)) {
    return countryCode === 'AU'
      ? 'Cape Grim Dry-Aged Grass-Fed Scotch Fillet / Rump'
      : 'Dry-Aged Heritage Grass-Fed Sirloin / Fillet Steak';
  }
  if (/lamb/i.test(base)) {
    return countryCode === 'AU'
      ? 'Organic Saltbush Pasture-Raised Lamb Backstrap'
      : 'Certified Organic Salt-Marsh Pasture Lamb Loin';
  }
  if (/pork/i.test(base)) {
    return 'Organic Heritage-Breed Free-Range Pork Medallions';
  }
  if (/salmon/i.test(base)) {
    return countryCode === 'NZ'
      ? 'Ōra King Artisan New Zealand Salmon Fillets'
      : countryCode === 'AU'
        ? 'Sashimi-Grade Tasmanian Atlantic Salmon Portions'
        : 'Wild-Caught / Organic Alpine Atlantic Salmon Fillets';
  }
  if (/cod|haddock|barramundi|hoki|white fish/i.test(base)) {
    return countryCode === 'AU'
      ? 'Wild Line-Caught Snapper / Saltwater Barramundi Fillets'
      : 'Day-Boat Wild Line-Caught Cod Loin / Halibut Fillets';
  }
  if (/prawn|shrimp/i.test(base)) {
    return countryCode === 'AU'
      ? 'Fresh Wild-Caught QLD Tiger / King Prawns'
      : 'Artisan Wild-Caught Jumbo King Prawns';
  }
  return `Certified Organic Artisan ${base}`;
}

export function localizeNonMeatIngredientName(name: string, countryCode: string): string {
  if (countryCode === 'AU') {
    return name
      .replace(/British Maris Piper Potatoes/gi, 'Australian Sebago / Washed Potatoes')
      .replace(/Braeburn Eating Apple/gi, 'Australian Pink Lady Apple')
      .replace(/Scottish Rolled Porridge Oats/gi, 'Australian Rolled Oats')
      .replace(/Ripe Fairtrade Bananas/gi, 'Queensland Cavendish Bananas')
      .replace(/Free-Range Medium Eggs/gi, 'Australian Free-Range Large Eggs')
      .replace(/0% Fat Greek-Style Natural Yoghurt/gi, 'High-Protein Natural Greek Yoghurt (Chobani-Style)')
      .replace(/Reduced-Fat Paneer \/ Grill Cheese/gi, 'Reduced-Fat Haloumi / Paneer Grill Cheese')
      .replace(/British/gi, 'Australian');
  }
  if (countryCode === 'US') {
    return name
      .replace(/British Maris Piper Potatoes/gi, 'Yukon Gold / Russet Potatoes')
      .replace(/Braeburn Eating Apple/gi, 'Honeycrisp Apple')
      .replace(/Scottish Rolled Porridge Oats/gi, 'Old-Fashioned Rolled Oats')
      .replace(/Wholemeal/gi, 'Whole Wheat')
      .replace(/Courgettes? & Cucumber/gi, 'Zucchini & Cucumber')
      .replace(/Courgette/gi, 'Zucchini')
      .replace(/British/gi, 'Domestic');
  }
  if (countryCode === 'NZ') {
    return name
      .replace(/British Maris Piper Potatoes/gi, 'NZ Agria Potatoes')
      .replace(/Braeburn Eating Apple/gi, 'NZ Royal Gala Apple')
      .replace(/Scottish Rolled Porridge Oats/gi, 'NZ Rolled Oats')
      .replace(/Ripe Fairtrade Bananas/gi, 'Tropical Cavendish Bananas')
      .replace(/British/gi, 'New Zealand');
  }
  if (countryCode === 'CA') {
    return name
      .replace(/British Maris Piper Potatoes/gi, 'Canadian Yukon Gold Potatoes')
      .replace(/Braeburn Eating Apple/gi, 'Ontario Honeycrisp Apple')
      .replace(/Scottish Rolled Porridge Oats/gi, 'Canadian Rolled Oats')
      .replace(/British/gi, 'Canadian');
  }
  return name;
}

export function localizeTitleAndCopy(
  text: string,
  loc: ResolvedLocationProfile,
  meatQualityTier: MeatQualityTier
): string {
  let out = text;

  if (loc.countryCode === 'AU') {
    out = out
      .replace(/Maris Pipers?/gi, 'Sebago Potatoes')
      .replace(/British/gi, 'Australian')
      .replace(/Devon Crab/gi, 'Australian Blue Swimmer Crab')
      .replace(/Braeburn/gi, 'Pink Lady')
      .replace(/courgette/gi, 'zucchini')
      .replace(/Courgette/gi, 'Zucchini')
      .replace(/UK supermarket/gi, 'Australian supermarket (Woolworths, Coles & ALDI)')
      .replace(/high-street noodle boxes/gi, 'takeaway CBD noodle boxes')
      .replace(/meal-deal drinks/gi, 'bottled cafe/convenience drinks');
  } else if (loc.countryCode === 'US') {
    out = out
      .replace(/Maris Pipers?/gi, 'Yukon Gold Potatoes')
      .replace(/British/gi, 'Homestyle')
      .replace(/Devon Crab/gi, 'Atlantic Lump Crab')
      .replace(/courgette/gi, 'zucchini')
      .replace(/Courgette/gi, 'Zucchini')
      .replace(/UK supermarket/gi, 'US grocery store');
  } else if (loc.countryCode === 'NZ') {
    out = out
      .replace(/Maris Pipers?/gi, 'Agria Potatoes')
      .replace(/British/gi, 'Kiwi Homestyle')
      .replace(/Devon Crab/gi, 'NZ Coastal Crab');
  }

  if (meatQualityTier === 'butcher_choice') {
    out = out.replace(/\bSeared Rump Steak\b/gi, 'Grass-Fed Seared Sirloin');
  } else if (meatQualityTier === 'premium_artisan') {
    out = out.replace(/\bSeared Rump Steak\b/gi, 'Dry-Aged Pasture Steak');
  }

  // Convert any GBP £x.xx figures embedded in tip strings when outside UK
  if (loc.currencyCode !== 'GBP' && loc.fxPerGbp !== 1) {
    out = out.replace(/£(\d+(?:\.\d{1,2})?)(\+?)/g, (_, numStr, plus) => {
      const converted = roundMoney(Number(numStr) * loc.fxPerGbp);
      const formatted = Number(numStr) % 1 === 0 && converted >= 5
        ? Math.round(converted).toString()
        : converted.toFixed(2);
      return `${loc.currencySymbol}${formatted}${plus || ''}`;
    });
  }

  return out;
}
