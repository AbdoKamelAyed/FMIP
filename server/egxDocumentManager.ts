export interface EgxOfficialDocument {
  id: string;
  fileName: string;
  filePath: string;
  titleEn: string;
  titleAr: string;
  authorityEn: string;
  authorityAr: string;
  date: string;
  fileSizeBytes: number;
  fileSizeFormatted: string;
  category: 'LISTING_RULES' | 'INVESTOR_GUIDE' | 'GOVERNANCE' | 'DISCLOSURES' | 'TRADING_SPECS';
  summaryEn: string;
  summaryAr: string;
  keyArticles: {
    number: string;
    topicEn: string;
    topicAr: string;
    ruleEn: string;
    ruleAr: string;
  }[];
}

export const EGX_DOCUMENTS_CATALOG: EgxOfficialDocument[] = [
  {
    id: 'egx-listing-guide-2025',
    fileName: 'EGX-Lisitng-Guide-July-2025_3d94d626.pdf',
    filePath: '/assets/aistudio/EGX-Lisitng-Guide-July-2025_3d94d626.pdf',
    titleEn: 'Official EGX Listing Rules & Procedures Guide (Updated July 2025)',
    titleAr: 'دليل قواعد وإجراءات قيد الأوراق المالية بالبورصة المصرية (المحدث يوليو 2025)',
    authorityEn: 'The Egyptian Exchange (EGX)',
    authorityAr: 'البورصة المصرية',
    date: 'July 2025',
    fileSizeBytes: 6033479,
    fileSizeFormatted: '5.75 MB',
    category: 'LISTING_RULES',
    summaryEn:
      'Comprehensive official rules governing equity listing on the EGX Main Market: issued capital thresholds, minimum free-float %, shareholder count, two years audited financial statements, and ongoing corporate governance.',
    summaryAr:
      'الدليل الشامل المنظم لقيد الأوراق المالية في السوق الرئيسي: معايير رأس المال المصدر، الحد الأدنى للأسهم حرة التداول، عدد المساهمين، القوائم المالية المدققة لعامين ماليين، ومتطلبات الحوكمة.',
    keyArticles: [
      {
        number: 'Article 7',
        topicEn: 'Main Market Capital Threshold',
        topicAr: 'الحد الأدنى لرأس المال المصدر والمدفوع',
        ruleEn: 'Minimum issued and fully paid-up capital of EGP 100 million for Egyptian joint-stock corporations on the Main Market.',
        ruleAr: 'ألا يقل رأس المال المصدر والمدفوع بالكامل عن 100 مليون جنيه مصري للشركات المساهمة المقيدة بالسوق الرئيسي.',
      },
      {
        number: 'Article 9',
        topicEn: 'Free Float Percentage',
        topicAr: 'نسبة الأسهم حرة التداول',
        ruleEn: 'At least 10% of total issued shares must be free-floating among public shareholders, or EGP 100M market value equivalent.',
        ruleAr: 'ألا تقل نسبة الأسهم حرة التداول عن 10٪ من إجمالي أسهم الشركة المصدرة، أو ما يعادل 100 مليون جنيه من القيمة السوقية.',
      },
      {
        number: 'Article 12',
        topicEn: 'Minimum Public Shareholders',
        topicAr: 'الحد الأدنى لعدد المساهمين',
        ruleEn: 'Minimum of 300 shareholders holding free-floating shares at the time of initial trading commencement.',
        ruleAr: 'ألا يقل عدد المساهمين في الأسهم حرة التداول عن 300 مساهم عند بدء التداول.',
      },
    ],
  },
  {
    id: 'egx-smes-nilex-guide-2023',
    fileName: 'EGX-SMEs-Listing-Guide_ar-08-02-2023_152f0cf9.pdf',
    filePath: '/assets/aistudio/EGX-SMEs-Listing-Guide_ar-08-02-2023_152f0cf9.pdf',
    titleEn: 'EGX SMEs NileX Listing Guide (Small & Medium Enterprises)',
    titleAr: 'دليل قيد وتداول الشركات الصغيرة والمتوسطة (سوق الشركات الصغيرة والمتوسطة - بورصة النيل)',
    authorityEn: 'The Egyptian Exchange (EGX)',
    authorityAr: 'البورصة المصرية',
    date: 'February 2023',
    fileSizeBytes: 684107,
    fileSizeFormatted: '668 KB',
    category: 'LISTING_RULES',
    summaryEn:
      'Tailored listing framework for emerging Egyptian SMEs with issued capital from EGP 1 million to 100 million, mandatory Nominated Advisor (Listing Sponsor), and growth path to the Main Market.',
    summaryAr:
      'الإطار التنظيمي الميسر لقيد الشركات الصغيرة والمتوسطة برأس مال من مليون إلى 100 مليون جنيه مع إلزامية وجود راعي قيد معتمد ومسار تأهيلي للانتقال للسوق الرئيسي.',
    keyArticles: [
      {
        number: 'Section 2',
        topicEn: 'NileX Capital Range',
        topicAr: 'نطاق رأس المال لبورصة النيل',
        ruleEn: 'Issued capital between EGP 1 million and EGP 100 million at the time of listing application.',
        ruleAr: 'رأس مال مصدر ومدفوع لا يقل عن مليون جنيه ولا يزيد على 100 مليون جنيه وقت تقديم طلب القيد.',
      },
      {
        number: 'Section 4',
        topicEn: 'Listing Sponsor Requirement',
        topicAr: 'راعي القيد المعتمد',
        ruleEn: 'Contract with an EGX-certified Listing Sponsor for at least 2 years post-listing to ensure regulatory compliance.',
        ruleAr: 'إلزام الشركة بالتعاقد مع راعي قيد معتمد من البورصة لمدة عامين على الأقل لضمان التوافق مع قواعد الإفصاح.',
      },
    ],
  },
  {
    id: 'egx-investor-guideline',
    fileName: 'investorGuideline_8f6bc955.pdf',
    filePath: '/assets/aistudio/investorGuideline_8f6bc955.pdf',
    titleEn: 'Official Investor Guide to The Egyptian Exchange (EGX)',
    titleAr: 'دليل المستثمر في البورصة المصرية',
    authorityEn: 'The Egyptian Exchange (EGX)',
    authorityAr: 'البورصة المصرية',
    date: '2023–2026 Reference',
    fileSizeBytes: 92883,
    fileSizeFormatted: '91 KB',
    category: 'INVESTOR_GUIDE',
    summaryEn:
      'Investor manual explaining trading session phases, broker accounts, buying/selling mechanisms, settlement cycles (T+0, T+1, T+2), circuit breaker price boundaries, and dividend rights.',
    summaryAr:
      'دليل المستثمر الذي يشرح مراحل جلسة التداول، فتح الحسابات لدى شركات السمسرة، آليات الشراء والبيع، دورات التسوية، الحدود السعرية، وحقوق المساهمين في توزيعات الأرباح.',
    keyArticles: [
      {
        number: 'Chapter 2',
        topicEn: 'Trading Hours & Auction Sessions',
        topicAr: 'مواعيد التداول وفترات المزادات',
        ruleEn: 'Pre-opening auction (09:30–10:00 EET), continuous trading (10:00–14:15 EET), and closing auction (14:15–14:30 EET).',
        ruleAr: 'جلسة استكشاف السعر (09:30–10:00)، جلسة التداول المستمر (10:00–14:15)، وجلسة مزاد الإغلاق (14:15–14:30 بتوقيت القاهرة).',
      },
      {
        number: 'Chapter 3',
        topicEn: 'Daily Circuit Breakers & Price Limits',
        topicAr: 'الحدود السعرية وإيقاف التداول المؤقت',
        ruleEn: 'Standard daily price fluctuation limit is ±20%. A temporary 10-minute trading halt occurs when a stock moves ±10%.',
        ruleAr: 'الحد الأقصى للتغير السعري اليومي ±20٪. ويتم إيقاف التداول مؤقتاً لمدة 10 دقائق عند وصول السهم إلى ±10٪.',
      },
      {
        number: 'Chapter 4',
        topicEn: 'Same-Day (T+0) & Next-Day (T+1) Trading',
        topicAr: 'آليات التداول السريع (T+0 و T+1)',
        ruleEn: 'Eligible liquid stocks permit same-day intra-session buying and selling (T+0) via authorized brokerage members.',
        ruleAr: 'إتاحة الشراء والبيع في ذات الجلسة (T+0) للأسهم النشطة والمستوفاة لمعايير السيولة عبر شركات السمسرة المرخصة.',
      },
    ],
  },
  {
    id: 'fra-decree-108-2021',
    fileName: 'Decree-108-for-2021_25-07-2021_07cbc323.pdf',
    filePath: '/assets/aistudio/Decree-108-for-2021_25-07-2021_07cbc323.pdf',
    titleEn: 'FRA Decree No. 108 of 2021 on Listing & Delisting Rules Amendments',
    titleAr: 'قرار مجلس إدارة الهيئة العامة للرقابة المالية رقم 108 لسنة 2021 بتعديل قواعد القيد والشطب',
    authorityEn: 'Financial Regulatory Authority (FRA)',
    authorityAr: 'الهيئة العامة للرقابة المالية',
    date: '25 July 2021',
    fileSizeBytes: 2851369,
    fileSizeFormatted: '2.72 MB',
    category: 'LISTING_RULES',
    summaryEn:
      'Major regulatory overhaul enacted by the FRA amending articles on capital requirements, corporate restructuring disclosures, mandatory tender offers, and minority shareholder protections.',
    summaryAr:
      'تعديلات جوهرية أصدرتها الهيئة العامة للرقابة المالية لتحديث قواعد قيد وشطب الأوراق المالية وحماية حقوق الأقلية وضوابط عروض الشراء الإجبارية.',
    keyArticles: [
      {
        number: 'Article 34',
        topicEn: 'Corporate Restructuring Disclosures',
        topicAr: 'إفصاحات إعادة الهيكلة والاندماج',
        ruleEn: 'Mandatory filing of independent financial valuation advisor reports prior to mergers, demergers, or capital increases.',
        ruleAr: 'إلزام الشركات بتقديم تقرير المستشار المالي المستقل قبل إتمام عمليات الاندماج أو التقسيم أو زيادة رأس المال.',
      },
    ],
  },
  {
    id: 'form-39-governance',
    fileName: 'Form-39-amended_a7165083.pdf',
    filePath: '/assets/aistudio/Form-39-amended_a7165083.pdf',
    titleEn: 'Form 39 (Amended) — Annual Corporate Governance & Corrective Actions Disclosure',
    titleAr: 'نموذج الإفصاح السنوي رقم (39) المعدل عن حوكمة الشركات والإجراءات التصحيحية',
    authorityEn: 'The Egyptian Exchange (EGX)',
    authorityAr: 'البورصة المصرية',
    date: 'Annual Regulatory Filing',
    fileSizeBytes: 128641,
    fileSizeFormatted: '125 KB',
    category: 'GOVERNANCE',
    summaryEn:
      'Mandatory annual disclosure document filed by all listed Egyptian companies disclosing board composition, independent directors, audit committee reports, and compliance with ESG and FRA standards.',
    summaryAr:
      'نموذج الإفصاح السنوي الإلزامي لكافة الشركات المقيدة لبيان تشكيل مجلس الإدارة، نسبة الأعضاء المستقلين، تقارير لجنة المراجعة، والتوافق مع معايير الاستدامة والحوكمة.',
    keyArticles: [
      {
        number: 'Clause 3',
        topicEn: 'Board Independence & Diversity',
        topicAr: 'استقلالية وتنوع مجلس الإدارة',
        ruleEn: 'At least two independent non-executive directors and at least 25% female board representation or two female directors.',
        ruleAr: 'ألا يقل عدد الأعضاء المستقلين من غير التنفيذيين عن عضوين وتمثيل المرأة بنسبة لا تقل عن 25٪ أو عضوتين على الأقل.',
      },
    ],
  },
  {
    id: 'egx-discdoc-2026',
    fileName: 'DiscDoc_ID54352_31-Mar-2026_ARB_72422b7d.pdf',
    filePath: '/assets/aistudio/DiscDoc_ID54352_31-Mar-2026_ARB_72422b7d.pdf',
    titleEn: 'EGX Listed Company Official Disclosure Document (March 2026 Filing)',
    titleAr: 'وثيقة إفصاح رسمية معتمدة لشركة مقيدة بالبورصة المصرية (إفصاح 31 مارس 2026)',
    authorityEn: 'The Egyptian Exchange Corporate Disclosures Department',
    authorityAr: 'إدارة الإفصاح بالبورصة المصرية',
    date: '31 March 2026',
    fileSizeBytes: 143729,
    fileSizeFormatted: '140 KB',
    category: 'DISCLOSURES',
    summaryEn:
      'Official verified EGX disclosure certificate documenting ordinary general assembly decisions, dividend payout schedules, and board approvals in compliance with disclosure rules.',
    summaryAr:
      'نموذج وثيقة إفصاح رسمية معتمدة توثق قرارات الجمعية العامة العادية وتوزيعات الأرباح النقدية المعتمدة للمساهمين.',
    keyArticles: [
      {
        number: 'Filing ID 54352',
        topicEn: 'Dividend Distribution Schedule',
        topicAr: 'جدول توزيع الكوبون النقدي',
        ruleEn: 'Record date and payment distribution timeline via Misr for Central Clearing, Depository and Registry (MCDR).',
        ruleAr: 'تحديد تاريخ نهاية الحق وتاريخ الصرف عبر شركة مصر للمقاصة والإيداع والقيد المركزي (MCDR).',
      },
    ],
  },
  {
    id: 'egx-trading-documentation',
    fileName: 'Documentation_41bdcf06.pdf',
    filePath: '/assets/aistudio/Documentation_41bdcf06.pdf',
    titleEn: 'EGX Technical Trading System & Order Matching Documentation',
    titleAr: 'الدليل التقني والتوثيقي لمنظومة التداول ومطابقة الأوامر بالبورصة المصرية',
    authorityEn: 'The Egyptian Exchange Market Operations',
    authorityAr: 'قطاع عمليات السوق بالبورصة المصرية',
    date: 'Technical Reference',
    fileSizeBytes: 2502282,
    fileSizeFormatted: '2.38 MB',
    category: 'TRADING_SPECS',
    summaryEn:
      'Technical architecture specifications of the EGX order matching engine: order types (Limit, Market, Stop), price/time priority, tick sizes, auction algorithms, and broker Gateway protocols.',
    summaryAr:
      'المواصفات الفنية التفصيلية لمحرك مطابقة الأوامر بالبورصة المصرية: أنواع الأوامر، أولويات التنفيذ، الحدود السعرية، خوارزميات مزادات الإغلاق، وبروتوكولات الربط.',
    keyArticles: [
      {
        number: 'Section 5',
        topicEn: 'Closing Auction Algorithm',
        topicAr: 'خوارزمية احتساب سعر الإغلاق في المزاد',
        ruleEn: 'Equilibrium price matching maximizing executed volume with minimum surplus allocation during the 14:15–14:30 auction session.',
        ruleAr: 'تحديد سعر التوازن المحقق لأعلى حجم تداول ممكن خلال مزاد الإغلاق في آخر 15 دقيقة من جلسة التداول اليومية.',
      },
    ],
  },
];
