const EXPENSE_RULES = [
  {
    category: 'Food',
    keywords: [
      'swiggy',
      'zomato',
      'dominos',
      'pizza',
      'kfc',
      'mcdonald',
      'burger',
      'starbucks',
      'third wave',
      'cafe',
      'coffee',
      'restaurant',
      'biryani',
      'bakery',
      'chai',
      'dining',
      'food',
      'eatfit',
      'faasos',
      'behrouz',
      'subway',
      'haldiram',
      'diner',
      'bistro',
      'lunch',
      'dinner',
      'breakfast',
    ],
  },
  {
    category: 'Groceries',
    keywords: [
      'bigbasket',
      'blinkit',
      'zepto',
      'instamart',
      'dmart',
      'reliance smart',
      'supermarket',
      'grocery',
      'groceries',
      'kirana',
      'vegetables',
      'fruits',
      'milk',
      'dairy',
      'spencer',
      'more megastore',
      'nature basket',
      'fresh',
    ],
  },
  {
    category: 'Shopping',
    keywords: [
      'amazon',
      'flipkart',
      'myntra',
      'ajio',
      'meesho',
      'nykaa',
      'decathlon',
      'zara',
      'croma',
      'reliance digital',
      'westside',
      'apple',
      'nike',
      'adidas',
      'ikea',
      'shopping',
      'mall',
      'store',
      'fashion',
      'electronics',
    ],
  },
  {
    category: 'Travel',
    keywords: [
      'uber',
      'ola',
      'rapido',
      'metro',
      'irctc',
      'indigo',
      'air india',
      'vistara',
      'makemytrip',
      'goibibo',
      'redbus',
      'petrol',
      'diesel',
      'fuel',
      'hpcl',
      'iocl',
      'bpcl',
      'shell',
      'fastag',
      'toll',
      'flight',
      'train',
      'cab',
      'auto',
      'bus',
      'parking',
      'commute',
    ],
  },
  {
    category: 'Bills',
    keywords: [
      'bescom',
      'electricity',
      'power bill',
      'water bill',
      'gas',
      'indane',
      'hp gas',
      'airtel',
      'jio',
      'vodafone',
      'vi ',
      'bsnl',
      'broadband',
      'fiber',
      'wifi',
      'recharge',
      'postpaid',
      'rent',
      'maintenance',
      'insurance',
      'lic',
      'dth',
      'tata play',
      'utility',
      'bill',
    ],
  },
  {
    category: 'Entertainment',
    keywords: [
      'netflix',
      'spotify',
      'prime video',
      'hotstar',
      'disney',
      'youtube',
      'bookmyshow',
      'pvr',
      'inox',
      'cinepolis',
      'sonyliv',
      'zee5',
      'steam',
      'playstation',
      'xbox',
      'movie',
      'concert',
      'gaming',
      'game',
    ],
  },
  {
    category: 'Education',
    keywords: [
      'udemy',
      'coursera',
      'unacademy',
      'upgrad',
      'scaler',
      'physicswallah',
      'byju',
      'edx',
      'pluralsight',
      'book',
      'kindle',
      'stationery',
      'college',
      'tuition',
      'university',
      'exam',
      'course',
      'workshop',
      'certification',
    ],
  },
  {
    category: 'Healthcare',
    keywords: [
      'pharmacy',
      'apollo',
      'medplus',
      '1mg',
      'pharmeasy',
      'netmeds',
      'hospital',
      'clinic',
      'doctor',
      'practo',
      'dental',
      'lab',
      'diagnostic',
      'medicine',
      'health',
      'medical',
      'cult.fit',
      'cultfit',
      'gym',
    ],
  },
];

const INCOME_RULES = [
  {
    category: 'Salary',
    keywords: ['salary', 'payroll', 'stipend', 'wages', 'techcorp', 'neft salary'],
  },
  {
    category: 'Freelance',
    keywords: ['freelance', 'consulting', 'invoice', 'upwork', 'fiverr', 'client'],
  },
  {
    category: 'Refund',
    keywords: ['refund', 'cashback', 'reversal', 'reward'],
  },
  {
    category: 'Allowance',
    keywords: ['allowance', 'pocket money', 'family', 'transfer from'],
  },
  {
    category: 'Investment',
    keywords: ['dividend', 'interest', 'mutual fund', 'zerodha', 'groww', 'returns'],
  },
];

/**
 * Automatically categorizes a transaction based on merchant/description text and type.
 * @param {string} text
 * @param {'expense'|'income'} type
 * @returns {{ category: string, matchedKeyword: string|null, confidence: 'high'|'medium'|'low' }}
 */
export function categorizeTransaction(text = '', type = 'expense') {
  const normalized = String(text).toLowerCase().trim();
  if (!normalized) {
    return {
      category: 'Others',
      matchedKeyword: null,
      confidence: 'low',
    };
  }

  const rules = type === 'income' ? INCOME_RULES : EXPENSE_RULES;

  for (const rule of rules) {
    for (const keyword of rule.keywords) {
      if (normalized.includes(keyword)) {
        return {
          category: rule.category,
          matchedKeyword: keyword,
          confidence: 'high',
        };
      }
    }
  }

  return {
    category: 'Others',
    matchedKeyword: null,
    confidence: 'low',
  };
}

export function getCategorizationRulesSummary() {
  return EXPENSE_RULES.map((rule) => ({
    category: rule.category,
    examples: rule.keywords.slice(0, 5),
  }));
}

