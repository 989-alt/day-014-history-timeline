const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  // Clear localStorage and stub any browser APIs before navigation
  await page.addInitScript(() => {
    localStorage.clear();
    // Stub speechSynthesis in case referenced by any CDN
    if (!window.speechSynthesis) {
      window.speechSynthesis = { speak: () => {}, cancel: () => {}, getVoices: () => [] };
    }
  });
  await page.goto('/');
  // Wait for timeline to render
  await page.waitForSelector('[data-testid="timeline"]');
});

test('1. 페이지 로드 - 타임라인과 필터 버튼이 표시된다', async ({ page }) => {
  const timeline = page.getByTestId('timeline');
  await expect(timeline).toBeAttached();

  const filterAll = page.getByTestId('filter-all');
  await expect(filterAll).toBeVisible();
  await expect(filterAll).toHaveClass(/active/);

  // Check that multiple era filter buttons exist
  await expect(page.getByTestId('filter-gojoseon')).toBeVisible();
  await expect(page.getByTestId('filter-goryeo')).toBeVisible();
  await expect(page.getByTestId('filter-joseon')).toBeVisible();
  await expect(page.getByTestId('filter-modern')).toBeVisible();
});

test('2. 이벤트 카드 렌더링 - 고조선 건국 카드가 존재한다', async ({ page }) => {
  const card = page.getByTestId('event-card-e001');
  await expect(card).toBeVisible();
  await expect(card).toContainText('고조선 건국');
  await expect(card).toContainText('기원전 2333년');
});

test('3. 시대 필터 - 고려 필터 클릭 시 고려 사건만 보인다', async ({ page }) => {
  await page.getByTestId('filter-goryeo').click();

  // 고려 필터가 활성 상태
  await expect(page.getByTestId('filter-goryeo')).toHaveClass(/active/);

  // 고려 사건 카드 존재 (918년 고려 건국)
  await expect(page.getByTestId('event-card-e013')).toBeVisible();

  // 조선 사건 카드 없음 (1392년 조선 건국)
  await expect(page.getByTestId('event-card-e023')).not.toBeVisible();
});

test('4. 사건 카드 클릭 - 모달이 열리고 올바른 내용이 표시된다', async ({ page }) => {
  // Click on 훈민정음 창제 card
  await page.getByTestId('event-card-e024').click();

  const modal = page.getByTestId('event-modal');
  await expect(modal).toHaveClass(/open/);

  const modalTitle = page.getByTestId('modal-title');
  await expect(modalTitle).toBeVisible();
  await expect(modalTitle).toContainText('훈민정음 창제');
});

test('5. 모달 닫기 - 닫기 버튼 클릭 시 모달이 닫힌다', async ({ page }) => {
  // Open modal first
  await page.evaluate(() => window.historyApp.openModal('e024'));

  const modal = page.getByTestId('event-modal');
  await expect(modal).toHaveClass(/open/);

  // Close via button
  await page.getByTestId('modal-close').click();
  await expect(modal).not.toHaveClass(/open/);
});

test('6. 검색 기능 - 검색어 입력 시 관련 사건만 표시된다', async ({ page }) => {
  const searchInput = page.getByTestId('search-input');
  await expect(searchInput).toBeVisible();

  await searchInput.fill('임진왜란');
  await page.waitForTimeout(300); // debounce

  // 임진왜란 카드는 표시되어야 함 (e026, e027)
  await expect(page.getByTestId('event-card-e026')).toBeVisible();

  // 고조선 건국 카드는 없어야 함
  await expect(page.getByTestId('event-card-e001')).not.toBeVisible();
});

test('7. AI 설명 폴백 - API 키 없을 때 폴백 설명이 표시된다', async ({ page }) => {
  // Open modal via global API
  await page.evaluate(() => window.historyApp.openModal('e036'));

  const aiBtn = page.getByTestId('ai-explain-btn');
  await expect(aiBtn).toBeVisible();
  await aiBtn.click();

  // Wait for result to appear (fallback is fast)
  const aiResult = page.getByTestId('ai-result');
  await expect(aiResult).toBeVisible({ timeout: 5000 });
  await expect(aiResult).not.toBeEmpty();
});

test('8. API 키 모달 - 열기/저장/닫기가 정상 동작한다', async ({ page }) => {
  await page.getByTestId('api-key-toggle').click();

  const apiModal = page.getByTestId('api-key-modal');
  await expect(apiModal).toHaveClass(/open/);

  const apiInput = page.getByTestId('api-key-input');
  await expect(apiInput).toBeVisible();

  await apiInput.fill('test-api-key-12345');
  await page.getByTestId('api-key-save').click();

  // Modal should close after save
  await expect(apiModal).not.toHaveClass(/open/);

  // Verify key was saved to localStorage
  const savedKey = await page.evaluate(() => localStorage.getItem('gemini_api_key'));
  expect(savedKey).toBe('test-api-key-12345');
});

test('9. 전체 보기 복원 - 필터 후 "전체" 클릭 시 모든 사건이 복원된다', async ({ page }) => {
  // Apply filter
  await page.getByTestId('filter-joseon').click();
  await expect(page.getByTestId('event-card-e023')).toBeVisible();
  await expect(page.getByTestId('event-card-e001')).not.toBeVisible();

  // Reset to all
  await page.getByTestId('filter-all').click();
  await expect(page.getByTestId('filter-all')).toHaveClass(/active/);
  await expect(page.getByTestId('event-card-e001')).toBeVisible();
  await expect(page.getByTestId('event-card-e023')).toBeVisible();
});

test('10. window.historyApp - 전역 API가 올바른 데이터를 노출한다', async ({ page }) => {
  const eventCount = await page.evaluate(() => window.historyApp.events.length);
  expect(eventCount).toBeGreaterThanOrEqual(40);

  const currentEra = await page.evaluate(() => window.historyApp.currentEra);
  expect(currentEra).toBe('all');

  // filterByEra via global API
  await page.evaluate(() => window.historyApp.filterByEra('goryeo'));
  const eraAfter = await page.evaluate(() => window.historyApp.currentEra);
  expect(eraAfter).toBe('goryeo');
});
