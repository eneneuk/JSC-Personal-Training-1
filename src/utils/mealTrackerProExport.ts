import ExcelJS from 'exceljs';
import {
  MEAT_QUALITY_TIERS,
  formatPlanMoney,
  formatShoppingCategoryLabel,
  type LocalStoreSearchResponse,
  type ProGeneratedMealPlan,
  type ProQuestionnaireInput,
} from '../types/mealTrackerPro';
import { formatDateDdMmYyyy } from './dateFormat';

function triggerBlobDownload(filename: string, content: BlobPart, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function downloadMealPlanAndRecipesHtml(
  plan: ProGeneratedMealPlan,
  questionnaire: ProQuestionnaireInput,
  storeComparison?: LocalStoreSearchResponse | null
): void {
  const sym = plan.currencySymbol || storeComparison?.currencySymbol || '£';
  const currCode = plan.currencyCode || storeComparison?.currencyCode || 'GBP';
  const areaLabel = plan.locationLabel || storeComparison?.locationLabel || 'Local Area';
  const tierSpec = MEAT_QUALITY_TIERS.find(
    (t) => t.id === (plan.meatQualityTier || questionnaire.meatQualityTier || 'standard')
  );

  const uniqueRecipesMap = new Map<string, ProGeneratedMealPlan['days'][number]['meals']['Breakfast']>();
  for (const day of plan.days) {
    (['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const).forEach((slot) => {
      const meal = day.meals[slot];
      const key = `${meal.slot}::${meal.title.toLowerCase()}`;
      if (!uniqueRecipesMap.has(key)) {
        uniqueRecipesMap.set(key, meal);
      }
    });
  }
  const uniqueRecipes = Array.from(uniqueRecipesMap.values());

  const categories = Array.from(new Set(plan.shoppingList.map((i) => i.category)));

  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
  <meta charset="UTF-8" />
  <title>JSC PT AI Meal Planner — 14-Day Meal Plan, Recipes &amp; Shopping List</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; padding: 32px; line-height: 1.5; background: #f8fafc; }
    .container { max-width: 980px; margin: 0 auto; background: #ffffff; padding: 32px; border: 1px solid #e2e8f0; border-radius: 12px; }
    h1 { font-size: 26px; margin: 0 0 6px; text-transform: uppercase; letter-spacing: -0.02em; }
    h2 { font-size: 19px; margin: 28px 0 12px; padding-bottom: 6px; border-bottom: 2px solid #0f172a; text-transform: uppercase; }
    h3 { font-size: 15px; margin: 16px 0 6px; color: #0f172a; }
    .meta { font-size: 13px; color: #475569; margin-bottom: 20px; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 20px; }
    .stat { background: #f1f5f9; padding: 12px; border-radius: 8px; border: 1px solid #cbd5e1; }
    .stat-label { font-size: 11px; text-transform: uppercase; color: #475569; font-weight: 700; }
    .stat-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 18px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 18px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #0f172a; color: #ffffff; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
    .num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; text-align: right; white-space: nowrap; }
    .recipe-card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px; margin-bottom: 14px; page-break-inside: avoid; }
    .recipe-meta { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: #334155; margin-bottom: 8px; }
    ul, ol { margin: 6px 0 10px 20px; padding: 0; font-size: 13px; }
    li { margin-bottom: 4px; }
    @media print { body { background: #fff; padding: 0; } .container { border: none; padding: 12px; } }
  </style>
</head>
<body>
  <div class="container">
    <h1>JSC PT &amp; Performance · AI Meal Planner</h1>
    <div class="meta">
      14-Day Budgeted Meal Planner, Weekly Shopping List &amp; Full Recipe Guide ·
      Generated: <strong>${escapeHtml(formatDateDdMmYyyy(plan.generatedAtIso || new Date()))}</strong> ·
      Area: <strong>${escapeHtml(areaLabel)} (${escapeHtml(currCode)})</strong> ·
      Diet: <strong>${escapeHtml(questionnaire.dietaryType.replace('_', ' ').toUpperCase())}</strong>${
        questionnaire.dietaryType === 'meat_eater' && tierSpec
          ? ` · Cut Quality: <strong>${escapeHtml(tierSpec.shortLabel)}</strong>`
          : ''
      } ·
      Household: <strong>${plan.householdAdults} Adult${plan.householdAdults > 1 ? 's' : ''}</strong>
    </div>

    <div class="grid-3">
      <div class="stat">
        <div class="stat-label">Weekly Food Budget</div>
        <div class="stat-val">${escapeHtml(formatPlanMoney(plan.weeklyBudgetGbp, sym))} / wk</div>
      </div>
      <div class="stat">
        <div class="stat-label">Week 1 / Week 2 Spend</div>
        <div class="stat-val">${escapeHtml(formatPlanMoney(plan.week1EstimatedSpendGbp, sym))} / ${escapeHtml(formatPlanMoney(plan.week2EstimatedSpendGbp, sym))}</div>
      </div>
      <div class="stat">
        <div class="stat-label">14-Day Est. Savings</div>
        <div class="stat-val">${escapeHtml(formatPlanMoney(plan.estimated14DaySavingsGbp, sym))} (${plan.savingsPercentage}%)</div>
      </div>
    </div>

    <h2>14-Day Meal Planner Overview</h2>
    <table>
      <thead>
        <tr>
          <th>Day</th>
          <th>Breakfast</th>
          <th>Lunch</th>
          <th>Dinner</th>
          <th>Snack</th>
          <th class="num">Daily Macros &amp; Cost</th>
        </tr>
      </thead>
      <tbody>
        ${plan.days
          .map(
            (d) => `<tr>
          <td><strong>${escapeHtml(d.dayLabel)}</strong></td>
          <td>${escapeHtml(d.meals.Breakfast.title)}</td>
          <td>${escapeHtml(d.meals.Lunch.title)}</td>
          <td>${escapeHtml(d.meals.Dinner.title)}</td>
          <td>${escapeHtml(d.meals.Snack.title)}</td>
          <td class="num">${d.dailyTotals.caloriesKcal} kcal<br/>P:${d.dailyTotals.proteinGrams}g C:${d.dailyTotals.carbsGrams}g F:${d.dailyTotals.fatGrams}g<br/><strong>${escapeHtml(formatPlanMoney(d.dailyTotals.estimatedCostGbp, sym))}</strong></td>
        </tr>`
          )
          .join('')}
      </tbody>
    </table>

    <h2>Weekly Shopping List &amp; Cost Breakdown (Incl. Herbs &amp; Spices)</h2>
    ${categories
      .map((cat) => {
        const items = plan.shoppingList.filter((i) => i.category === cat);
        return `<h3>${escapeHtml(formatShoppingCategoryLabel(cat))}</h3>
        <table>
          <thead>
            <tr>
              <th>Ingredient</th>
              <th>Pack Size</th>
              <th class="num">Week 1 Qty &amp; Cost</th>
              <th class="num">Week 2 Qty &amp; Cost</th>
              <th class="num">14-Day Total</th>
              <th>Smart Saving Note</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map(
                (item) => `<tr>
              <td><strong>${escapeHtml(item.name)}</strong></td>
              <td>${escapeHtml(item.packSizeLabel)}</td>
              <td class="num">${item.week1Quantity}x (${escapeHtml(formatPlanMoney(item.week1CostGbp, sym))})</td>
              <td class="num">${item.week2Quantity}x (${escapeHtml(formatPlanMoney(item.week2CostGbp, sym))})</td>
              <td class="num"><strong>${escapeHtml(formatPlanMoney(item.total14DayCostGbp, sym))}</strong></td>
              <td>${escapeHtml(item.bulkSavingNote)}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>`;
      })
      .join('')}

    ${
      storeComparison
        ? `<h2>Local Supermarket Price Comparison (${escapeHtml(storeComparison.locationLabel)})</h2>
        <table>
          <thead>
            <tr>
              <th>Supermarket</th>
              <th>Branch / Area</th>
              <th class="num">Weekly Basket</th>
              <th class="num">14-Day Basket</th>
              <th class="num">Saving vs High Avg</th>
            </tr>
          </thead>
          <tbody>
            ${storeComparison.stores
              .map(
                (s) => `<tr>
              <td><strong>${escapeHtml(s.storeName)}</strong></td>
              <td>${escapeHtml(s.branchSummary)} (${escapeHtml(s.distanceNote)})</td>
              <td class="num">${escapeHtml(formatPlanMoney(s.week1BasketGbp, sym))}</td>
              <td class="num">${escapeHtml(formatPlanMoney(s.fourteenDayBasketGbp, sym))}</td>
              <td class="num">${escapeHtml(formatPlanMoney(s.vsAverageSavingGbp, sym))}</td>
            </tr>`
              )
              .join('')}
          </tbody>
        </table>`
        : ''
    }

    <h2>Money-Saving &amp; Batch-Cooking Coaching Tips</h2>
    <ul>
      ${plan.moneySavingTips.map((tip) => `<li>${escapeHtml(tip)}</li>`).join('')}
    </ul>

    <h2>Full Recipe Plans &amp; Step-by-Step Cooking Methods (${uniqueRecipes.length} Unique Meals)</h2>
    ${uniqueRecipes
      .map(
        (r) => `<div class="recipe-card">
        <h3>[${escapeHtml(r.slot)}] ${escapeHtml(r.title)}</h3>
        <div class="recipe-meta">
          Style: ${escapeHtml(r.cuisineStyle)} · Prep: ${r.prepMinutes}m · Cook: ${r.cookMinutes}m ·
          Est. Cost: ${escapeHtml(formatPlanMoney(r.estimatedCostPerServingGbp, sym))}/serving ·
          ${r.caloriesKcal} kcal (P: ${r.proteinGrams}g | C: ${r.carbsGrams}g | F: ${r.fatGrams}g | Fibre: ${r.fibreGrams}g)
        </div>
        <div style="font-size:12px;color:#047857;margin-bottom:8px;"><strong>Batch &amp; Cost Tip:</strong> ${escapeHtml(r.moneySavingTip)}</div>
        <strong>Ingredients:</strong>
        <ul>
          ${r.ingredients
            .map(
              (ing) =>
                `<li>${escapeHtml(ing.name)} — ${escapeHtml(ing.quantityLabel)} (${escapeHtml(formatPlanMoney(ing.estimatedPortionCostGbp, sym))})</li>`
            )
            .join('')}
        </ul>
        <strong>Cooking Method:</strong>
        <ol>
          ${r.cookingMethodSteps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}
        </ol>
        <div style="font-size:11px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:6px;margin-top:8px;">
          Allergen responsibility notice: It is your responsibility to verify all listed ingredients and product labels to ensure you are not allergic to any ingredient before preparing or consuming this meal as the recipe specifies.
        </div>
      </div>`
      )
      .join('')}
  </div>
</body>
</html>`;

  const dateSlug = formatDateDdMmYyyy(new Date());
  triggerBlobDownload(
    `JSC-AI-Meal-Tracker-Pro-14-Day-Plan-and-Recipes-${dateSlug}.html`,
    html,
    'text/html;charset=utf-8'
  );
}

export function downloadShoppingListCsv(plan: ProGeneratedMealPlan): void {
  const sym = plan.currencySymbol || '£';
  const currCode = plan.currencyCode || 'GBP';
  const headers = [
    'Category',
    'Ingredient',
    'Pack Size',
    'Week 1 Packs',
    `Week 1 Cost (${currCode})`,
    'Week 2 Packs',
    `Week 2 Cost (${currCode})`,
    `14-Day Total Cost (${currCode})`,
    'Meals Used In',
    'Money-Saving Note',
  ];

  const escapeCsvCell = (value: string | number) => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = plan.shoppingList.map((item) =>
    [
      formatShoppingCategoryLabel(item.category),
      item.name,
      item.packSizeLabel,
      item.week1Quantity,
      item.week1CostGbp.toFixed(2),
      item.week2Quantity,
      item.week2CostGbp.toFixed(2),
      item.total14DayCostGbp.toFixed(2),
      item.usedInMealsCount,
      item.bulkSavingNote,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  rows.push('');
  rows.push(
    [
      'SUMMARY',
      'Weekly Budget Target',
      '',
      '',
      plan.weeklyBudgetGbp.toFixed(2),
      '',
      plan.weeklyBudgetGbp.toFixed(2),
      plan.fourteenDayBudgetGbp.toFixed(2),
      '',
      `Estimated 14-Day Savings: ${formatPlanMoney(plan.estimated14DaySavingsGbp, sym)} (${plan.savingsPercentage}%)`,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  rows.push(
    [
      'SUMMARY',
      'Planned Shopping Total',
      '',
      '',
      plan.week1EstimatedSpendGbp.toFixed(2),
      '',
      plan.week2EstimatedSpendGbp.toFixed(2),
      plan.total14DaySpendGbp.toFixed(2),
      '',
      `14-Day Bespoke Menu & Batch-Prep Shopping Plan`,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\n');
  const dateSlug = formatDateDdMmYyyy(new Date());
  triggerBlobDownload(
    `JSC-AI-Meal-Tracker-Pro-Weekly-Shopping-List-${dateSlug}.csv`,
    csvContent,
    'text/csv;charset=utf-8'
  );
}

export function downloadPlainTextMealAndShoppingPack(plan: ProGeneratedMealPlan): void {
  const sym = plan.currencySymbol || '£';
  const lines: string[] = [];
  lines.push('====================================================================');
  lines.push('JSC PT & PERFORMANCE — AI MEAL TRACKER PRO (14-DAY PLAN & SHOPPING)');
  lines.push('====================================================================');
  if (plan.locationLabel) {
    lines.push(`Local Area: ${plan.locationLabel} (${plan.currencyCode || 'GBP'})`);
  }
  lines.push(`Weekly Budget: ${formatPlanMoney(plan.weeklyBudgetGbp, sym)} | 14-Day Budget: ${formatPlanMoney(plan.fourteenDayBudgetGbp, sym)}`);
  lines.push(
    `Planned Spend: Week 1 ${formatPlanMoney(plan.week1EstimatedSpendGbp, sym)} | Week 2 ${formatPlanMoney(plan.week2EstimatedSpendGbp, sym)} | 14-Day Total ${formatPlanMoney(plan.total14DaySpendGbp, sym)}`
  );
  lines.push(
    `Estimated 14-Day Savings: ${formatPlanMoney(plan.estimated14DaySavingsGbp, sym)} (${plan.savingsPercentage}% saved vs unplanned food shop)`
  );
  lines.push('');
  lines.push('--- WEEKLY SHOPPING LIST (MAIN INGREDIENTS) ---');
  plan.shoppingList
    .filter((item) => item.category !== 'Herbs & Spices')
    .forEach((item) => {
      lines.push(
        `[ ] ${item.name} (${item.packSizeLabel}) — Wk1: ${item.week1Quantity}x (${formatPlanMoney(item.week1CostGbp, sym)}) | Wk2: ${item.week2Quantity}x (${formatPlanMoney(item.week2CostGbp, sym)}) | ${formatShoppingCategoryLabel(item.category)}`
      );
    });
  lines.push('');
  lines.push('--- HERBS & SPICES CHECKLIST (TICK IF ALREADY IN CUPBOARD) ---');
  plan.shoppingList
    .filter((item) => item.category === 'Herbs & Spices')
    .forEach((item) => {
      lines.push(
        `[ ] ${item.name} (${item.packSizeLabel}) — Wk1: ${item.week1Quantity}x (${formatPlanMoney(item.week1CostGbp, sym)}) | Used in ${item.usedInMealsCount} meals`
      );
    });
  lines.push('');
  lines.push('--- 14-DAY MEAL PLANNER ---');
  plan.days.forEach((day) => {
    lines.push(
      `${day.dayLabel} (${day.dailyTotals.caloriesKcal} kcal | P:${day.dailyTotals.proteinGrams}g C:${day.dailyTotals.carbsGrams}g F:${day.dailyTotals.fatGrams}g | ${formatPlanMoney(day.dailyTotals.estimatedCostGbp, sym)})`
    );
    lines.push(`  • Breakfast: ${day.meals.Breakfast.title}`);
    lines.push(`  • Lunch:     ${day.meals.Lunch.title}`);
    lines.push(`  • Dinner:    ${day.meals.Dinner.title}`);
    lines.push(`  • Snack:     ${day.meals.Snack.title}`);
  });

  const dateSlug = formatDateDdMmYyyy(new Date());
  triggerBlobDownload(
    `JSC-AI-Meal-Tracker-Pro-Pocket-Summary-${dateSlug}.txt`,
    lines.join('\n'),
    'text/plain;charset=utf-8'
  );
}

export async function downloadSupermarketShoppingListXlsx(params: {
  plan: ProGeneratedMealPlan;
  storeComparison: LocalStoreSearchResponse;
  selectedStoreName?: string | null;
  checkedShopIds?: Record<string, boolean>;
}): Promise<void> {
  const { plan, storeComparison, selectedStoreName, checkedShopIds = {} } = params;
  const activeStoreName =
    selectedStoreName &&
    storeComparison.stores.some(
      (s) => s.storeName.toLowerCase() === selectedStoreName.trim().toLowerCase()
    )
      ? storeComparison.stores.find(
          (s) => s.storeName.toLowerCase() === selectedStoreName.trim().toLowerCase()
        )!.storeName
      : null;

  const selectedStoreObj = activeStoreName
    ? storeComparison.stores.find((s) => s.storeName === activeStoreName) || null
    : null;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'JSC PT AI Meal Planner';
  workbook.created = new Date();

  const sheetTitle = activeStoreName ? `${activeStoreName} Shopping List` : 'Shopping Checklist';
  const sheet = workbook.addWorksheet(sheetTitle.slice(0, 31), {
    views: [{ state: 'frozen', ySplit: 6 }],
  });

  const shoppingByName = new Map(
    plan.shoppingList.map((item) => [item.name.trim().toLowerCase(), item])
  );

  // Merge plan items with storeComparison.ingredientPrices so every item has category, qty & store pricing
  const rowsData = storeComparison.ingredientPrices.map((row) => {
    const matched = shoppingByName.get(row.ingredientName.trim().toLowerCase());
    const week1Qty = matched ? matched.week1Quantity : 1;
    const week2Qty = matched ? matched.week2Quantity : 1;
    const category = matched ? formatShoppingCategoryLabel(matched.category) : 'Grocery & Pantry';
    const isChecked = matched ? Boolean(checkedShopIds[matched.id]) : false;
    const bulkNote = matched?.bulkSavingNote || '';
    const storeUnitPrice = activeStoreName
      ? Number(row.pricesByStore[activeStoreName] ?? row.cheapestPriceGbp ?? 0)
      : Number(row.cheapestPriceGbp ?? 0);

    return {
      isChecked,
      category,
      ingredientName: row.ingredientName,
      packSizeLabel: row.packSizeLabel,
      week1Qty,
      week2Qty,
      storeName: activeStoreName || row.cheapestStore,
      unitPrice: Math.round(storeUnitPrice * 100) / 100,
      pricesByStore: row.pricesByStore,
      bulkNote,
    };
  });

  // Order rows cleanly by aisle category then ingredient name for easy in-store walking
  rowsData.sort((a, b) => {
    const catCmp = a.category.localeCompare(b.category);
    return catCmp !== 0 ? catCmp : a.ingredientName.localeCompare(b.ingredientName);
  });

  const sym = storeComparison.currencySymbol || plan.currencySymbol || '£';
  const excelNumFmt = sym === '£' ? '£#,##0.00' : `"${sym.replace(/"/g, '')}"#,##0.00`;
  const storeColumns = activeStoreName ? [] : storeComparison.stores.map((s) => s.storeName);

  const baseHeaders = activeStoreName
    ? [
        'Collected?',
        'Aisle / Category',
        'Ingredient',
        'Pack Size',
        'Week 1 Packs',
        'Week 2 Packs',
        `${activeStoreName} Pack Price (${sym})`,
        `Week 1 Cost (${sym})`,
        `14-Day Cost (${sym})`,
        'Smart Saving Note',
      ]
    : [
        'Collected?',
        'Aisle / Category',
        'Ingredient',
        'Pack Size',
        'Week 1 Packs',
        'Week 2 Packs',
        'Cheapest Store',
        `Best Pack Price (${sym})`,
        `Week 1 Best Cost (${sym})`,
        `14-Day Best Cost (${sym})`,
        ...storeColumns.map((name) => `${name} Pack (${sym})`),
      ];

  const totalCols = baseHeaders.length;
  const lastColLetter = sheet.getColumn(totalCols).letter;

  // Row 1: Banner Title
  sheet.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = activeStoreName
    ? `JSC PT & PERFORMANCE · ${activeStoreName.toUpperCase()} SUPERMARKET SHOPPING LIST`
    : 'JSC PT & PERFORMANCE · LOCAL SUPERMARKET SHOPPING CHECKLIST';
  titleCell.font = { bold: true, size: 14, color: { argb: 'FFFCD34D' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 28;

  // Row 2: Subtitle & In-Store Tip
  sheet.mergeCells(`A2:${lastColLetter}2`);
  const subCell = sheet.getCell('A2');
  subCell.value = selectedStoreObj
    ? `${selectedStoreObj.branchSummary} (${selectedStoreObj.distanceNote}) · Generated ${formatDateDdMmYyyy(new Date())} · Tap "Collected?" in Column A to tick off each purchase in-store`
    : `Local Area: ${storeComparison.locationLabel} · Generated ${formatDateDdMmYyyy(new Date())} · Tap "Collected?" in Column A to tick off each purchase in-store`;
  subCell.font = { size: 10, italic: true, color: { argb: 'FF334155' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 20;

  const dataStartRow = 7;
  const dataEndRow = Math.max(dataStartRow, dataStartRow + rowsData.length - 1);

  // Row 3 & 4: Live Interactive Checklist KPI Summary Bar
  sheet.getCell('A3').value = 'Total Items';
  sheet.getCell('A4').value = { formula: `COUNTA(C${dataStartRow}:C${dataEndRow})` };

  sheet.getCell('B3').value = 'Collected';
  sheet.getCell('B4').value = {
    formula: `COUNTIF(A${dataStartRow}:A${dataEndRow},"☑ Collected")`,
  };

  sheet.getCell('C3').value = 'Still To Buy';
  sheet.getCell('C4').value = {
    formula: `COUNTIF(A${dataStartRow}:A${dataEndRow},"☐ To Buy")`,
  };

  sheet.getCell('D3').value = activeStoreName ? `${activeStoreName} Wk 1 Total` : 'Cheapest Wk 1 Total';
  sheet.getCell('D4').value = { formula: `SUM(H${dataStartRow}:H${dataEndRow})` };
  sheet.getCell('D4').numFmt = excelNumFmt;

  sheet.getCell('E3').value = 'Wk 1 Left To Spend';
  sheet.getCell('E4').value = {
    formula: `SUMIF(A${dataStartRow}:A${dataEndRow},"☐ To Buy",H${dataStartRow}:H${dataEndRow})`,
  };
  sheet.getCell('E4').numFmt = excelNumFmt;

  sheet.getCell('F3').value = activeStoreName ? `${activeStoreName} 14-Day` : 'Cheapest 14-Day';
  sheet.getCell('F4').value = { formula: `SUM(I${dataStartRow}:I${dataEndRow})` };
  sheet.getCell('F4').numFmt = excelNumFmt;

  if (!activeStoreName) {
    // Comparison mode uses Col I for Wk1 Best Cost & Col J for 14-Day Best Cost
    sheet.getCell('D4').value = { formula: `SUM(I${dataStartRow}:I${dataEndRow})` };
    sheet.getCell('E4').value = {
      formula: `SUMIF(A${dataStartRow}:A${dataEndRow},"☐ To Buy",I${dataStartRow}:I${dataEndRow})`,
    };
    sheet.getCell('F4').value = { formula: `SUM(J${dataStartRow}:J${dataEndRow})` };
  }

  for (let colIdx = 1; colIdx <= 6; colIdx++) {
    const labelCell = sheet.getRow(3).getCell(colIdx);
    const valCell = sheet.getRow(4).getCell(colIdx);
    labelCell.font = { bold: true, size: 9, color: { argb: 'FF475569' } };
    labelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    labelCell.alignment = { horizontal: 'center', vertical: 'middle' };
    valCell.font = { bold: true, size: 12, color: { argb: 'FF065F46' } };
    valCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    valCell.alignment = { horizontal: 'center', vertical: 'middle' };
    labelCell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    valCell.border = {
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  }
  sheet.getRow(3).height = 18;
  sheet.getRow(4).height = 22;
  sheet.getRow(5).height = 8;

  // Row 6: Table Headers
  const headerRow = sheet.getRow(6);
  headerRow.values = baseHeaders;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
    cell.border = {
      bottom: { style: 'medium', color: { argb: 'FFF59E0B' } },
    };
  });

  // Populate Data Rows
  rowsData.forEach((item, idx) => {
    const rowNum = dataStartRow + idx;
    const row = sheet.getRow(rowNum);
    row.height = 21;

    if (activeStoreName) {
      row.values = [
        item.isChecked ? '☑ Collected' : '☐ To Buy',
        item.category,
        item.ingredientName,
        item.packSizeLabel,
        item.week1Qty,
        item.week2Qty,
        item.unitPrice,
        { formula: `E${rowNum}*G${rowNum}` },
        { formula: `(E${rowNum}+F${rowNum})*G${rowNum}` },
        item.bulkNote,
      ];
      row.getCell(7).numFmt = excelNumFmt;
      row.getCell(8).numFmt = excelNumFmt;
      row.getCell(9).numFmt = excelNumFmt;
    } else {
      row.values = [
        item.isChecked ? '☑ Collected' : '☐ To Buy',
        item.category,
        item.ingredientName,
        item.packSizeLabel,
        item.week1Qty,
        item.week2Qty,
        item.storeName,
        item.unitPrice,
        { formula: `E${rowNum}*H${rowNum}` },
        { formula: `(E${rowNum}+F${rowNum})*H${rowNum}` },
        ...storeColumns.map((sName) =>
          Math.round(Number(item.pricesByStore[sName] ?? item.unitPrice ?? 0) * 100) / 100
        ),
      ];
      row.getCell(8).numFmt = excelNumFmt;
      row.getCell(9).numFmt = excelNumFmt;
      row.getCell(10).numFmt = excelNumFmt;
      for (let sc = 0; sc < storeColumns.length; sc++) {
        row.getCell(11 + sc).numFmt = excelNumFmt;
      }
    }

    // Dropdown data validation on Column A for quick in-store tick-off in Excel / Sheets
    row.getCell(1).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"☐ To Buy,☑ Collected"'],
      showErrorMessage: true,
      errorTitle: 'Select Purchase Status',
      error: 'Choose "☐ To Buy" or "☑ Collected".',
    };
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
    row.getCell(1).font = {
      bold: true,
      size: 10,
      color: { argb: item.isChecked ? 'FF047857' : 'FF0F172A' },
    };

    const zebraBg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    row.eachCell({ includeEmpty: true }, (cell, cNum) => {
      if (cNum !== 1) {
        cell.font = {
          size: 10,
          strike: item.isChecked,
          color: { argb: item.isChecked ? 'FF64748B' : 'FF0F172A' },
        };
      }
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: item.isChecked ? 'FFECFDF5' : zebraBg },
      };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (cNum >= 5 && cNum <= (activeStoreName ? 9 : 10 + storeColumns.length)) {
        if (!( !activeStoreName && cNum === 7 )) {
          cell.alignment = { horizontal: 'right', vertical: 'middle' };
        }
      }
    });
  });

  // Conditional formatting so ticking "☑ Collected" in Excel automatically turns the row green + strikethrough
  if (rowsData.length > 0) {
    sheet.addConditionalFormatting({
      ref: `A${dataStartRow}:${lastColLetter}${dataEndRow}`,
      rules: [
        {
          type: 'expression',
          priority: 1,
          formulae: [`$A${dataStartRow}="☑ Collected"`],
          style: {
            fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFD1FAE5' } },
            font: { strike: true, color: { argb: 'FF065F46' } },
          },
        },
      ],
    });
  }

  sheet.autoFilter = `A6:${lastColLetter}${dataEndRow}`;

  // Set clean readable column widths
  const widths = activeStoreName
    ? [15, 22, 34, 20, 14, 14, 20, 16, 16, 40]
    : [15, 22, 34, 20, 14, 14, 17, 18, 19, 19, ...storeColumns.map(() => 15)];
  widths.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const dateSlug = formatDateDdMmYyyy(new Date());
  const storeSlug = activeStoreName
    ? activeStoreName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '')
    : 'Local-Supermarkets';

  triggerBlobDownload(
    `JSC-Shopping-List-${storeSlug}-${dateSlug}.xlsx`,
    buffer,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

