const { test, expect } = require('@playwright/test');
const path = require('path');
const { pathToFileURL } = require('url');

const FILE_URL = pathToFileURL(path.resolve(__dirname, '../pizza_delivery_prob.html')).href;

test.describe('Pizza Delivery Speed Probability — Acceptance Criteria', () => {

  test('AC1: Loads SW1A 1AA with 10 ranked shops within 6s even when upstream APIs fail', async ({ page }) => {
    // Abort Overpass, OSRM, TfL, and Open-Meteo to verify fallback resilience
    await page.route(/(overpass-api\.de|overpass\.kumi\.systems|router\.project-osrm\.org|api\.tfl\.gov\.uk|api\.open-meteo\.com)/, route => {
      route.abort('failed');
    });

    const start = Date.now();
    await page.goto(FILE_URL);

    const cards = page.locator('#results .shop-card');
    await expect(cards).toHaveCount(10, { timeout: 6000 });
    expect(Date.now() - start).toBeLessThan(6000);

    // Verify default postcode and descending Win Probability sort
    await expect(page.locator('#postcode')).toHaveValue(/SW1A\s*1AA/i);
    const badges = await cards.locator('.badge').allInnerTexts();
    const probs = badges.map(b => parseFloat(b));
    for (let i = 1; i < probs.length; i++) {
      expect(probs[i - 1]).toBeGreaterThanOrEqual(probs[i]);
    }
  });

  test('AC2: No API key prompts, ratings, or per-shop busyness sliders in UI', async ({ page }) => {
    await page.goto(FILE_URL);
    await expect(page.locator('#results .shop-card')).toHaveCount(10, { timeout: 8000 });

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toMatch(/api\s*key/i);
    expect(bodyText).not.toMatch(/trustpilot/i);
    expect(bodyText).not.toMatch(/google\s*(rating|stars)/i);

    // Zero range inputs allowed inside shop cards
    await expect(page.locator('#results .shop-card input[type="range"]')).toHaveCount(0);
  });

  test('AC3: Single-active inline drawer opens Esri Gray map & TBT, and moves cleanly without blank tiles', async ({ page }) => {
    await page.goto(FILE_URL);
    const cards = page.locator('#results .shop-card');
    await expect(cards).toHaveCount(10, { timeout: 8000 });

    // Open drawer on Card #1
    const firstBtn = cards.nth(0).getByRole('button', { name: /show live conditions/i });
    await firstBtn.click();

    const drawer = page.locator('#live-drawer');
    await expect(drawer).toBeVisible();
    await expect(cards.nth(0).getByRole('button', { name: /hide live conditions/i })).toBeVisible();

    // Verify Esri Gray Canvas default and non-zero map dimensions
    await expect(page.locator('#tileSelect')).toHaveValue(/esriGray|gray/i);
    const mapBox = await page.locator('#map').boundingBox();
    expect(mapBox.width).toBeGreaterThan(200);
    expect(mapBox.height).toBeGreaterThan(200);

    // Verify Turn-by-Turn list is populated
    const tbtItems = drawer.locator('#tbt-list li');
    expect(await tbtItems.count()).toBeGreaterThan(0);

    // Open drawer on Card #2 — Card #1 must close, only 1 drawer exists
    await cards.nth(1).getByRole('button', { name: /show live conditions/i }).click();
    await expect(page.locator('#live-drawer')).toHaveCount(1);
    await expect(drawer).toBeVisible();
    await expect(cards.nth(0).getByRole('button', { name: /show live conditions/i })).toBeVisible();
    await expect(cards.nth(1).getByRole('button', { name: /hide live conditions/i })).toBeVisible();

    // Confirm Leaflet map still has valid dimensions after DOM move
    const movedMapBox = await page.locator('#map').boundingBox();
    expect(movedMapBox.width).toBeGreaterThan(200);
    expect(movedMapBox.height).toBeGreaterThan(200);
  });

  test('AC4: Distances render in mi/yd and external links open shop websites without toggling drawer', async ({ page }) => {
    await page.goto(FILE_URL);
    const cards = page.locator('#results .shop-card');
    await expect(cards).toHaveCount(10, { timeout: 8000 });

    const resultsText = await page.locator('#results').innerText();
    expect(resultsText).toMatch(/\b\d+(\.\d+)?\s*mi\b/i);
    expect(resultsText).not.toMatch(/\b\d+(\.\d+)?\s*km\b/i);

    // Check external link attributes and ensure no Google Maps links
    const firstLink = cards.nth(0).locator('a[target="_blank"]').first();
    await expect(firstLink).toBeVisible();
    const href = await firstLink.getAttribute('href');
    expect(href).toBeTruthy();
    expect(href).not.toMatch(/google\.com\/maps/i);

    // Clicking the link must not open the inline drawer
    const [popup] = await Promise.all([
      page.waitForEvent('popup').catch(() => null),
      firstLink.click()
    ]);
    if (popup) await popup.close();
    await expect(page.locator('#live-drawer')).toBeHidden();
  });

  test('AC5: Advanced sliders recalculate Monte Carlo ETA without destroying the open drawer', async ({ page }) => {
    await page.goto(FILE_URL);
    const cards = page.locator('#results .shop-card');
    await expect(cards).toHaveCount(10, { timeout: 8000 });

    // Open drawer on Card #1
    await cards.nth(0).getByRole('button', { name: /show live conditions/i }).click();
    await expect(page.locator('#live-drawer')).toBeVisible();

    const initialMetrics = await cards.nth(0).locator('.metrics').innerText();

    // Expand Advanced <details> and increase Base Prep slider
    await page.locator('details summary', { hasText: /advanced/i }).click();
    const prepSlider = page.locator('#prepSlider');
    await expect(prepSlider).toBeVisible();
    await prepSlider.fill('30');
    await prepSlider.dispatchEvent('input');

    // Verify ETA updated and drawer remained open and intact
    const updatedMetrics = await cards.nth(0).locator('.metrics').innerText();
    expect(updatedMetrics).not.toEqual(initialMetrics);
    await expect(page.locator('#live-drawer')).toBeVisible();
    const mapBox = await page.locator('#map').boundingBox();
    expect(mapBox.height).toBeGreaterThan(200);
  });

});
