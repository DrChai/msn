import { AccountGroupMap, BankAdapter, BankPageMode, InjectedPageFn } from './type';

const wealthsimpleDetectPageMode: InjectedPageFn<[], BankPageMode> = () => {
  const pathname = window.location.pathname.toLowerCase();
  const pageText = document.body?.innerText?.replace(/\s+/g, ' ').toLowerCase() ?? '';

  const hasMatchingElement = (selectors: string[]) => selectors.some((selector) => Boolean(document.querySelector(selector)));
  const isWealthsimpleAccountLabel = (text: string) =>
    text === 'Chequing' || text.startsWith('Credit card • ') || text.startsWith('Joint chequing • ') || /saving|save/i.test(text);
  const hasWealthsimpleHomeAccounts = () =>
    Array.from(document.querySelectorAll('a[href^="/app/account-details/"]')).some((link) => {
      if (!(link instanceof HTMLAnchorElement)) {
        return false;
      }

      const labelledBy = link.getAttribute('aria-labelledby');
      const contentRoot = labelledBy ? document.getElementById(labelledBy) ?? link : link;
      const balance = link.closest('li')?.querySelector('[data-account-value-stack] [data-text-tabular-nums][data-text-weight="bold"]');
      const text = (balance ?? contentRoot).textContent?.replace(/\s+/g, ' ').trim() ?? '';
      return /\$\s*[\d,]+(?:\.\d{2})?/.test(text);
    });
  const hasWealthsimpleBalanceAccounts = () => {
    const isCurrencyLine = (text: string) => /[-+−–]?\s*\$[\d,]+(?:\.\d{2})?(?:\s*[A-Z]{3})?/.test(text);
    const isNoiseLine = (text: string) => {
      const normalized = text.toLowerCase();
      return (
        normalized === 'today' ||
        normalized === 'yesterday' ||
        normalized.includes('recent activity') ||
        normalized.includes('transaction history') ||
        normalized.includes('purchase') ||
        normalized.includes('direct deposit') ||
        normalized.includes('interac e-transfer') ||
        normalized.includes('pre-authorized debit') ||
        normalized.includes('transfer out')
      );
    };
    const isLikelyAccountLabel = (text: string) => {
      const normalized = text.toLowerCase();
      return (
        normalized === 'chequing' ||
        normalized.startsWith('joint chequing') ||
        normalized.includes('credit card') ||
        normalized.includes('cash') ||
        normalized.includes('tfsa') ||
        normalized.includes('rrsp') ||
        normalized.includes('fhsa') ||
        normalized.includes('resp') ||
        normalized.includes('invest') ||
        normalized.includes('save')
      );
    };

    return Array.from(
      document.querySelectorAll(
        'button, a, [role="button"], [data-testid*="account"], [data-testid*="holding"], [data-testid*="portfolio"], [data-testid*="product"]',
      ),
    ).some((element) => {
      if (!(element instanceof HTMLElement)) {
        return false;
      }

      const lines = element.innerText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const amount = lines.find(isCurrencyLine);
      const label = lines.find((line) => isLikelyAccountLabel(line) && !isNoiseLine(line));

      return Boolean(amount && label);
    });
  };
  const hasCashActivityRows = () => Boolean(document.querySelector('[data-fullstory="cash-activities"] button[aria-expanded]'));
  const hasWealthsimpleActivityTransactions = () =>
    Array.from(document.querySelectorAll('button[aria-controls][id$="-header"]')).some((button) => {
      if (!(button instanceof HTMLElement)) {
        return false;
      }

      const texts = Array.from(button.querySelectorAll('p'))
        .map((element) => element.textContent?.replace(/\s+/g, ' ').trim() ?? '')
        .filter(Boolean);

      const hasAccountLabel = texts.some((text) => isWealthsimpleAccountLabel(text));
      const hasAmount = texts.some((text) => /[-+−–]?\s*\$[\d,]+(?:\.\d{2})?\s*[A-Z]{3}/.test(text));

      return hasAccountLabel && hasAmount;
    });

  const transactionSelectors = [
    '[data-testid*="activity"]',
    '[data-testid*="transaction"]',
    '[aria-label*="activity" i]',
    '[aria-label*="transaction" i]',
    '[role="table"]',
    'table',
  ];

  const balanceSelectors = [
    '[data-testid*="account"]',
    '[data-testid*="holding"]',
    '[data-testid*="portfolio"]',
    '[aria-label*="account" i]',
    '[aria-label*="holding" i]',
    '[role="table"]',
    'table',
  ];

  if ((pathname === '/app/home' || document.querySelector('[data-fullstory="page-home"]')) && hasWealthsimpleHomeAccounts()) {
    return 'balances';
  }

  if (
    hasCashActivityRows() ||
    hasWealthsimpleActivityTransactions() ||
    ((pathname.includes('/activity') ||
      pathname.includes('/transactions') ||
      pageText.includes('recent activity') ||
      pageText.includes('transaction history')) &&
      hasMatchingElement(transactionSelectors))
  ) {
    return 'transactions';
  }

  if (
    (hasWealthsimpleHomeAccounts() ||
      hasWealthsimpleBalanceAccounts() ||
      pathname.includes('/app/home') ||
      pathname.includes('/accounts') ||
      pathname.includes('/portfolio') ||
      pathname.includes('/invest') ||
      pageText.includes('net worth') ||
      pageText.includes('holdings')) &&
    (hasWealthsimpleHomeAccounts() || hasMatchingElement(balanceSelectors))
  ) {
    return 'balances';
  }

  return 'unknown';
};

const wealthsimpleExtractAccountGroups: InjectedPageFn<[], AccountGroupMap> = () => {
  const accountLinks = Array.from(document.querySelectorAll('a[href^="/app/account-details/"]'));
  const containers = accountLinks.filter((element) => {
    if (!(element instanceof HTMLAnchorElement)) {
      return false;
    }

    const labelledBy = element.getAttribute('aria-labelledby');
    const contentRoot = labelledBy ? document.getElementById(labelledBy) ?? element : element;
    const balance = element.closest('li')?.querySelector('[data-account-value-stack] [data-text-tabular-nums][data-text-weight="bold"]');
    const text = (balance ?? contentRoot).textContent?.replace(/\s+/g, ' ').trim() ?? '';
    return /\$\s*[\d,]+(?:\.\d{2})?/.test(text);
  });

  if (containers.length === 0) {
    return {} as AccountGroupMap;
  }

  return {
    all: 'All Wealthsimple accounts',
  };
};

const wealthsimpleExtractAccounts: InjectedPageFn<[selectedGroupKeys: string[]], Account[]> = (selectedGroupKeys) => {
  const shouldReadAll = selectedGroupKeys.length === 0 || selectedGroupKeys.includes('all');
  if (!shouldReadAll) {
    return [];
  }

  const isCurrencyLine = (text: string) => /[-+−–]?\s*\$[\d,]+(?:\.\d{2})?(?:\s*[A-Z]{3})?/.test(text);
  const isPerformanceLine = (text: string) => /(?:all time|today|this month|this year|action required|bi-weekly)/i.test(text);
  const isCountLine = (text: string) => /^\d+\s+accounts?$/i.test(text);
  const isStatusLine = (text: string) =>
    /^(managed|alt investments|crypto|action required)$/i.test(text.trim());
  const isNoiseLine = (text: string) => {
    const normalized = text.toLowerCase();
    return (
      normalized === 'today' ||
      normalized === 'yesterday' ||
      normalized.includes('recent activity') ||
      normalized.includes('transaction history') ||
      isCountLine(text) ||
      isPerformanceLine(text) ||
      isStatusLine(text)
    );
  };
  const getElementLines = (element: Element | null): string[] => {
    if (!(element instanceof HTMLElement)) {
      return [];
    }

    return element.innerText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  };
  const readText = (element: Element | null | undefined): string => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const getGroupTitle = (link: HTMLAnchorElement): string => {
    const accountGroup = link.closest('[data-account-list-group]');
    const groupTitle = readText(accountGroup?.querySelector('button[aria-expanded] [data-text-weight="bold"]:not([data-text-tabular-nums])'));
    if (groupTitle) {
      return groupTitle;
    }

    const region = link.closest('[role="region"]');
    if (!(region instanceof HTMLElement)) {
      return '';
    }

    const labelledBy = region.getAttribute('aria-labelledby');
    if (!labelledBy) {
      return '';
    }

    const header = document.getElementById(labelledBy);
    const headerLines = getElementLines(header);
    return headerLines.find((line) => !isNoiseLine(line) && !isCurrencyLine(line)) ?? '';
  };
  const buildAccountName = (primaryName: string, secondaryName: string, groupTitle: string): string => {
    const normalizedPrimary = primaryName.toLowerCase();
    const normalizedSecondary = secondaryName.toLowerCase();
    const normalizedGroup = groupTitle.toLowerCase();

    if (
      secondaryName &&
      normalizedSecondary !== normalizedPrimary &&
      !isNoiseLine(secondaryName) &&
      !isCurrencyLine(secondaryName)
    ) {
      return `${primaryName} • ${secondaryName}`;
    }

    if (
      groupTitle &&
      normalizedGroup !== normalizedPrimary &&
      !normalizedPrimary.includes(normalizedGroup) &&
      !isNoiseLine(groupTitle)
    ) {
      return `${groupTitle} • ${primaryName}`;
    }

    return primaryName;
  };

  const containers = Array.from(document.querySelectorAll('a[href^="/app/account-details/"]'));
  const seen = new Set<string>();
  const accounts: Account[] = [];

  containers.forEach((container, index) => {
    if (!(container instanceof HTMLAnchorElement)) {
      return;
    }

    const labelledBy = container.getAttribute('aria-labelledby');
    const contentRoot = labelledBy ? document.getElementById(labelledBy) ?? container : container;
    const balanceStack = container.closest('li')?.querySelector('[data-account-value-stack]');

    // The refreshed home page uses an empty link over the account row. Read the
    // accessible label and balance stack separately, excluding performance values.
    if (balanceStack) {
      const primaryName = readText(contentRoot.querySelector('[data-text-size="small"][data-text-truncate]'));
      const secondaryName = readText(contentRoot.querySelector('[data-text-size="xsmall"][data-text-color="tertiary"]'));
      const balance = readText(balanceStack.querySelector('[data-text-tabular-nums][data-text-weight="bold"]')).replace(/[−–]/g, '-');
      const key = container.getAttribute('href');

      const isValidBalance = /^[-+]?\s*\$\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?(?:\s*[A-Z]{3})?$/.test(balance);
      if (!primaryName || !key || !isValidBalance || seen.has(key)) {
        return;
      }

      seen.add(key);
      accounts.push({ key, name: buildAccountName(primaryName, secondaryName, getGroupTitle(container)), balance });
      return;
    }

    const lines = getElementLines(contentRoot);

    if (lines.length === 0) {
      return;
    }

    const balance = lines.find(isCurrencyLine) ?? '';
    const contentLines = lines.filter((line) => line !== balance && !isNoiseLine(line) && !isCurrencyLine(line));
    const primaryName = contentLines[0] ?? `Wealthsimple account ${index + 1}`;
    const secondaryName = contentLines[1] ?? '';
    const groupTitle = getGroupTitle(container);
    const name = buildAccountName(primaryName, secondaryName, groupTitle);
    const key = container.getAttribute('href') ?? `${name}-${index}`;

    if (!balance || !name || isNoiseLine(name)) {
      return;
    }

    const dedupeKey = key;

    if (seen.has(dedupeKey)) {
      return;
    }

    seen.add(dedupeKey);
    accounts.push({
      key,
      name,
      balance,
    });
  });

  return accounts;
};

const wealthsimpleExtractTransactions: InjectedPageFn<[], Transaction[]> = () => {
  const readText = (element: Element | null): string => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  const inferAccountType = (accountLabel: string): TransactionAccountType => {
    if (/\bcredit card\b/i.test(accountLabel)) {
      return 'credit_card';
    }
    if (/\b(?:chequing|checking)\b/i.test(accountLabel)) {
      return 'checking';
    }
    if (/saving|save/i.test(accountLabel)) {
      return 'savings';
    }
    return 'unknown';
  };

  const parseAmount = (value: string): { rawAmountValue: number; currencyCode: string | null } | null => {
    const normalized = value.replace(/[−–]/g, '-').trim();
    const match = normalized.match(/^([+-])?\s*\$\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?)\s*([A-Z]{3})?$/);
    if (!match) {
      return null;
    }

    const magnitude = Number(match[2].replace(/,/g, ''));
    if (!Number.isFinite(magnitude)) {
      return null;
    }

    return {
      rawAmountValue: match[1] === '-' ? -magnitude : magnitude,
      currencyCode: match[3] ?? null,
    };
  };

  const formatDate = (date: Date): string =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  const calendarDate = (year: number, month: number, day: number): string | null => {
    const date = new Date(year, month, day);
    return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day ? formatDate(date) : null;
  };

  const parseTransactionDate = (value: string): string | null => {
    const normalized = value.trim().toLowerCase();
    const today = new Date();

    if (normalized === 'today' || normalized === 'yesterday') {
      if (normalized === 'yesterday') {
        today.setDate(today.getDate() - 1);
      }
      return formatDate(today);
    }

    const iso = normalized.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) {
      return calendarDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    }

    const monthDay = normalized.match(/^([a-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/);
    if (!monthDay) {
      return null;
    }

    const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
    const month = months.findIndex((name) => name === monthDay[1] || name.slice(0, 3) === monthDay[1]);
    const day = Number(monthDay[2]);
    if (month === -1) {
      return null;
    }

    const year = monthDay[3]
      ? Number(monthDay[3])
      : today.getFullYear() - Number(month > today.getMonth() || (month === today.getMonth() && day > today.getDate()));
    return calendarDate(year, month, day);
  };

  const findDateForRow = (row: Element): string | null => {
    let current: Element | null = row;

    while (current) {
      let sibling = current.previousElementSibling;
      while (sibling) {
        const headings = sibling.matches('h2, h3') ? [sibling] : Array.from(sibling.querySelectorAll('h2, h3'));
        const heading = headings.filter((element) => !element.closest('[data-fullstory="cash-activities"]')).pop();
        if (heading) {
          return parseTransactionDate(readText(heading));
        }
        sibling = sibling.previousElementSibling;
      }
      current = current.parentElement;
    }

    return null;
  };

  const createTransaction = (
    date: string,
    amountText: string,
    merchant: string,
    accountName: string,
    accountType: TransactionAccountType,
    category: string,
    index: number,
  ): Transaction | null => {
    const amount = parseAmount(amountText);
    if (!amount || !merchant || !accountName) {
      return null;
    }

    return {
      key: `${date}-${amountText}-${merchant}-${accountName}-${index}`,
      date,
      amountText,
      amountValue: Math.abs(amount.rawAmountValue),
      rawAmountValue: amount.rawAmountValue,
      currencyCode: amount.currencyCode,
      cardProductName: accountName,
      merchant,
      description: category || merchant,
      maskedCardNumber: '',
      cardLastFour: '',
      accountName,
      accountType,
      type: amount.rawAmountValue < 0 ? 'debit' : 'credit',
      category,
    };
  };

  // Account details pages group their activity entries under h3 date headings.
  // The data attributes identify the fields without relying on generated CSS class names.
  const cashActivities = Array.from(document.querySelectorAll('[data-fullstory="cash-activities"]')).filter((row) =>
    row.querySelector('button[aria-expanded] [data-text-variant="label.large-bold"][data-text-tabular-nums]'),
  );
  if (cashActivities.length > 0) {
    const pageAccountName = readText(document.querySelector('[data-fullstory="page-account-details"] h1'));
    const transactions: Transaction[] = [];

    cashActivities.forEach((row, index) => {
      const button = row.querySelector('button[aria-expanded]');
      if (!button) {
        return;
      }

      const primary = button.querySelector('[data-text-variant="heading.xsmall-bold"][data-text-color="primary"]');
      const secondary = button.querySelector('[data-text-variant="body.small"][data-text-color="secondary"]');
      const merchant = readText(primary?.querySelector('[data-text-variant="label.large-bold"]') ?? primary);
      const amountText = readText(button.querySelector('[data-text-variant="label.large-bold"][data-text-tabular-nums]'));
      const category = readText(secondary?.querySelector('[data-text-weight="medium"]') ?? null);
      const accountName = readText(secondary?.querySelector('[data-text-weight="regular"][data-text-color="tertiary"]') ?? null) || pageAccountName;
      const date = findDateForRow(row);
      if (!date) {
        return;
      }

      const transaction = createTransaction(date, amountText, merchant, accountName, inferAccountType(accountName), category, index);
      if (transaction) {
        transactions.push(transaction);
      }
    });

    return transactions;
  }

  // Preserve the older activity timeline layout, whose transaction buttons contain paragraphs.
  const isLegacyAccountLabel = (text: string) =>
    text === 'Chequing' || text.startsWith('Credit card • ') || text.startsWith('Joint chequing • ') || /saving|save/i.test(text);

  const transactions: Transaction[] = [];
  let currentDate: string | null = null;

  document.querySelectorAll('h2, h3, button[aria-controls][id$="-header"]').forEach((element, index) => {
    if (element.matches('h2, h3')) {
      currentDate = parseTransactionDate(readText(element));
      return;
    }

    const texts = Array.from(element.querySelectorAll('p')).map(readText).filter(Boolean);
    const amountText = texts.find((text) => parseAmount(text) !== null) ?? '';
    const accountLabel = texts.find(isLegacyAccountLabel) ?? '';
    const contentTexts = texts.filter((text) => text !== amountText && text !== accountLabel);
    const merchant = contentTexts[0] ?? '';
    const category = contentTexts[1] ?? '';
    const accountName = accountLabel.includes('•') ? accountLabel.split('•').pop()?.trim() ?? accountLabel : accountLabel;
    const date = currentDate ?? findDateForRow(element);
    if (!date) {
      return;
    }

    const transaction = createTransaction(date, amountText, merchant, accountName, inferAccountType(accountLabel), category, index);
    if (transaction) {
      transactions.push(transaction);
    }
  });

  return transactions;
};

export const WEALTHSIMPLE_BANK_ADAPTER: BankAdapter = {
  id: 'ws',
  name: 'Wealthsimple',
  domainHosts: ['app.wealthsimple.com', 'my.wealthsimple.com'],
  capabilities: {
    balances: true,
    transactions: true,
  },
  detectPageMode: wealthsimpleDetectPageMode,
  extractAccountGroups: wealthsimpleExtractAccountGroups,
  extractAccounts: wealthsimpleExtractAccounts,
  extractTransactions: wealthsimpleExtractTransactions,
};
