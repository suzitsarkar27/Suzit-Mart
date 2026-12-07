import { GoogleGenAI, Type } from '@google/genai';
import { db } from './db';
import {
  LandingPage,
  LandingPageCodeFileInput,
  LandingPageHeroSlide,
  LandingPageLanguage,
  LandingPagePricingTier,
  LandingPageTheme,
} from '../src/types';

export interface GenerateLandingPageInput {
  prompt: string;
  productId?: string;
  itemName?: string;
  price?: number;
  compareAtPrice?: number;
  sku?: string;
  productImage?: string;
  galleryImages?: string[];
  language?: LandingPageLanguage;
  theme?: LandingPageTheme;
  refinementInstruction?: string;
  currentDraft?: Partial<LandingPage>;
  codeFiles?: LandingPageCodeFileInput[];
  codeStrategy?: 'auto' | 'exact_html' | 'ai_compile';
}

const DEFAULT_STUDIO_IMAGES = [
  '/assets/images/lp_studio_flagship_hero.jpg',
  '/assets/images/lp_studio_lifestyle_banner.jpg',
  '/assets/images/lp_studio_gadget_detail.jpg',
  '/assets/images/lp_studio_box_kit.jpg',
];

function slugifyTitle(input: string): string {
  const base = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 64);
  return base || `item-${Date.now().toString().slice(-6)}`;
}

function normalizeImageUrl(raw: string | undefined, fallback: string): string {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  if (
    s.startsWith('/') ||
    s.startsWith('https://') ||
    s.startsWith('http://') ||
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(s)
  ) {
    return s;
  }
  return fallback;
}

export function looksLikeCodeInput(raw: string): boolean {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (/<!doctype\s+html/i.test(s) || /<html[\s>]/i.test(s)) return true;
  if (/<(section|header|main|article|footer|nav|style|script|div|form|table)\b[^>]*>/i.test(s) && /<\/[a-z]+>/i.test(s)) {
    return true;
  }
  if (
    /(import\s+[\s\S]*?\s+from\s+['"]|export\s+(default\s+)?(function|const|class)\b|className\s*=|React\.FC|useState\s*\()/i.test(
      s
    )
  ) {
    return true;
  }
  if (/(@tailwind|@keyframes|:root\s*\{|\.[a-z0-9_-]+\s*\{[\s\S]*?:[\s\S]*?;)/i.test(s)) {
    return true;
  }
  return false;
}

function extractInlineOrPastedCode(prompt: string): { htmlPart: string; extraInstruction: string } {
  const trimmed = String(prompt || '').trim();
  const fenced = trimmed.match(/```(?:html|htm|tsx|jsx|css|javascript|js|svg)?\s*\n([\s\S]*?)```/i);
  if (fenced) {
    const code = fenced[1].trim();
    const rest = trimmed.replace(fenced[0], '').trim();
    return { htmlPart: code, extraInstruction: rest };
  }
  const docStart = trimmed.search(/<!doctype\s+html|<html[\s>]/i);
  if (docStart >= 0) {
    const docEndMatch = trimmed.slice(docStart).match(/<\/html>/i);
    if (docEndMatch && docEndMatch.index !== undefined) {
      const endIdx = docStart + docEndMatch.index + docEndMatch[0].length;
      return {
        htmlPart: trimmed.slice(docStart, endIdx).trim(),
        extraInstruction: (trimmed.slice(0, docStart) + ' ' + trimmed.slice(endIdx)).trim(),
      };
    }
    return {
      htmlPart: trimmed.slice(docStart).trim(),
      extraInstruction: trimmed.slice(0, docStart).trim(),
    };
  }
  return { htmlPart: trimmed, extraInstruction: '' };
}

function hasReactOrComponentSyntax(code: string): boolean {
  return /(import\s+[\s\S]*?\s+from\s+['"]|export\s+(default\s+)?(function|const|class)\b|className\s*=|useState\s*\(|useEffect\s*\(|onClick\s*=\s*\{|<[A-Z][A-Za-z0-9]*[\s/>])/m.test(
    code
  );
}

function isPureStandaloneHtmlOrCssJs(
  files: LandingPageCodeFileInput[],
  inlinePrompt: string
): { canDirectAssemble: boolean; assembledHtml: string; note: string } {
  if (files.length > 0) {
    const exts = files.map((f) => (f.name.split('.').pop() || '').toLowerCase());
    const hasReactFile = exts.some((e) => ['tsx', 'jsx', 'ts', 'vue', 'svelte'].includes(e));
    if (hasReactFile) return { canDirectAssemble: false, assembledHtml: '', note: '' };

    const htmlFiles = files.filter((f) => /\.(html?|htm)$/i.test(f.name));
    const cssFiles = files.filter((f) => /\.css$/i.test(f.name));
    const jsFiles = files.filter((f) => /\.js$/i.test(f.name));
    const totalContent = files.map((f) => f.content).join('\n');

    if (hasReactOrComponentSyntax(totalContent)) {
      return { canDirectAssemble: false, assembledHtml: '', note: '' };
    }

    if (htmlFiles.length > 0) {
      let html = htmlFiles.map((f) => f.content).join('\n');
      const css = cssFiles.map((f) => f.content).join('\n');
      const js = jsFiles.map((f) => f.content).join('\n');

      if (css) {
        const styleTag = `<style>\n${css}\n</style>`;
        html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${styleTag}\n</head>`) : `${styleTag}\n${html}`;
      }
      if (js) {
        const scriptTag = `<script>\n${js}\n</script>`;
        html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${scriptTag}\n</body>`) : `${html}\n${scriptTag}`;
      }
      return { canDirectAssemble: true, assembledHtml: html, note: 'Assembled uploaded HTML/CSS/JS files directly.' };
    }
    return { canDirectAssemble: false, assembledHtml: '', note: '' };
  }

  // Inline code in prompt (no uploaded files)
  if (looksLikeCodeInput(inlinePrompt) && !hasReactOrComponentSyntax(inlinePrompt)) {
    const { htmlPart, extraInstruction } = extractInlineOrPastedCode(inlinePrompt);
    const hasCustomRequest =
      extraInstruction.length > 25 &&
      !/(use this|convert|create|make|build|ei code|এই কোড|পেজ বানাও|তৈরি)/i.test(extraInstruction);
    if (!hasCustomRequest && /<(?:!doctype\s+html|html|section|div|header|main)\b/i.test(htmlPart)) {
      return { canDirectAssemble: true, assembledHtml: htmlPart, note: 'Assembled pasted HTML code directly.' };
    }
  }

  return { canDirectAssemble: false, assembledHtml: '', note: '' };
}

const BRIDGE_MARKER = 'data-sz-lp-bridge="1"';

export function sanitizeCustomLandingHtml(rawHtml: string): string {
  let html = String(rawHtml || '').trim().slice(0, 300000);
  if (!html) return '';

  // Remove any previously injected SuzitMart bridge script before re-injecting cleanly
  html = html.replace(/<script[^>]*data-sz-lp-bridge="1"[^>]*>[\s\S]*?<\/script>/gi, '');

  // Block dangerous URI schemes & unwanted navigation hijacks
  html = html
    .replace(/(href|src|action)\s*=\s*(['"])\s*(?:javascript|vbscript):[\s\S]*?\2/gi, '$1=$2#lp-order-form$2')
    .replace(/<meta[^>]*http-equiv\s*=\s*['"]?refresh['"]?[^>]*>/gi, '')
    .replace(/<base\b[^>]*>/gi, '');

  // Wrap partial HTML fragments cleanly in HTML5 document shell
  if (!/<!doctype\s+html/i.test(html) && !/<html[\s>]/i.test(html)) {
    html = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="UTF-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1.0" />\n<title>Landing Page</title>\n</head>\n<body class="bg-white text-zinc-900 antialiased">\n${html}\n</body>\n</html>`;
  }

  // Ensure responsive viewport meta tag exists
  if (!/<meta[^>]*name\s*=\s*['"]viewport['"]/i.test(html)) {
    const vp = '<meta name="viewport" content="width=device-width, initial-scale=1.0" />';
    html = /<head[^>]*>/i.test(html)
      ? html.replace(/<head[^>]*>/i, (m) => `${m}\n${vp}`)
      : html.replace(/<html[^>]*>/i, (m) => `${m}\n<head>${vp}</head>`);
  }

  // Auto-inject Tailwind CDN if Tailwind utility classes are used without a CDN/stylesheet already present
  const usesTailwind = /(class\s*=\s*["'][^"']*\b(?:flex|grid|bg-|text-|px-|py-|rounded-|max-w-|sm:|md:|lg:))/i.test(html);
  const hasTailwindOrCss = /cdn\.tailwindcss\.com|tailwindcss/i.test(html);
  if (usesTailwind && !hasTailwindOrCss) {
    const tw = '<script src="https://cdn.tailwindcss.com"></script>';
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${tw}\n</head>`) : `${tw}\n${html}`;
  }

  // Inject clean height auto-resizer & order CTA bridge (works cleanly inside opaque-origin sandboxed iframe)
  const bridgeScript = `<script ${BRIDGE_MARKER}>
(function(){
  function postH(){
    try{
      var h=Math.max(document.documentElement?document.documentElement.scrollHeight:0,document.body?document.body.scrollHeight:0,420);
      window.parent.postMessage({type:'SZ_LP_HEIGHT',height:Math.min(20000,h)},'*');
    }catch(e){}
  }
  window.addEventListener('load',postH);
  window.addEventListener('resize',postH);
  if(typeof ResizeObserver!=='undefined'){try{new ResizeObserver(postH).observe(document.documentElement||document.body);}catch(e){}}
  setTimeout(postH,120);setTimeout(postH,500);setTimeout(postH,1400);
  document.addEventListener('click',function(ev){
    var el=ev.target&&ev.target.closest?ev.target.closest('a,button'):null;
    if(!el)return;
    var href=(el.getAttribute('href')||'').trim().toLowerCase();
    var txt=(el.textContent||'').trim().toLowerCase();
    var isOrderHref=href==='#order'||href==='#checkout'||href==='#lp-order-form'||href==='#buy'||el.hasAttribute('data-order');
    var isBtnOrder=el.tagName==='BUTTON'&&el.type!=='submit'&&!el.onclick&&/order|buy now|shop now|claim|অর্ডার|কিনুন/.test(txt);
    if(isOrderHref||isBtnOrder){
      ev.preventDefault();
      window.parent.postMessage({type:'SZ_LP_SCROLL_ORDER'},'*');
    }
  });
})();
</script>`;

  if (/<\/body>/i.test(html)) {
    html = html.replace(/<\/body>/i, `${bridgeScript}\n</body>`);
  } else {
    html += `\n${bridgeScript}`;
  }

  return html;
}

const LANDING_PAGE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    inferredProductName: {
      type: Type.STRING,
      description: 'Clean product name extracted from prompt or code.',
    },
    inferredPrice: {
      type: Type.NUMBER,
      description: 'Primary single-unit offer price in BDT integer extracted from prompt or code.',
    },
    inferredCompareAtPrice: {
      type: Type.NUMBER,
      description: 'Original regular price in BDT integer if discount applies (0 if none).',
    },
    suggestedTheme: {
      type: Type.STRING,
      description: 'Best fitting visual theme from: daraz, obsidian, editorial, cobalt, emerald.',
    },
    title: { type: Type.STRING, description: 'Concise internal page name and campaign title.' },
    slug: {
      type: Type.STRING,
      description: 'Clean URL slug in lowercase ASCII with hyphens only (e.g. sony-xm5-dhaka-offer).',
    },
    heroEyebrow: { type: Type.STRING, description: 'Short 3-6 word eyebrow kicker line.' },
    heroHeadline: { type: Type.STRING, description: 'Crisp high-converting hero headline under 12 words.' },
    heroSubheadline: {
      type: Type.STRING,
      description: 'Concrete 1-2 sentence value proposition with measurable product outcome.',
    },
    primaryCtaLabel: { type: Type.STRING, description: 'Clear action-focused CTA label under 6 words.' },
    offerNotice: {
      type: Type.STRING,
      description: 'Practical shipping, warranty, and Cash on Delivery policy sentence.',
    },
    flashCountdownHours: {
      type: Type.INTEGER,
      description: 'Campaign urgency timer window in hours between 4 and 48.',
    },
    heroSlides: {
      type: Type.ARRAY,
      description: '3 distinct responsive campaign banner slides for the Hero Carousel.',
      items: {
        type: Type.OBJECT,
        properties: {
          badgeText: { type: Type.STRING, description: 'Short banner badge e.g. Flash Offer, Eid Special, Official Box.' },
          headline: { type: Type.STRING, description: 'Bold slide headline under 10 words.' },
          subheadline: { type: Type.STRING, description: 'Detailed value point visible clearly on mobile & desktop.' },
          ctaLabel: { type: Type.STRING, description: 'Action label e.g. Order Now with COD.' },
          highlightNote: { type: Type.STRING, description: 'Short perk e.g. Free Dhaka Express Delivery.' },
        },
        required: ['badgeText', 'headline', 'subheadline', 'ctaLabel', 'highlightNote'],
      },
    },
    galleryCaptions: {
      type: Type.ARRAY,
      description: '4 short captions matching product showcase gallery views.',
      items: { type: Type.STRING },
    },
    pricingTiers: {
      type: Type.ARRAY,
      description: '3 clear pricing/bundle packages (1 unit, 2 units Combo, 3 units Family/Gift pack).',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: 'Tier name e.g. Single Pack, Duo Combo Pack, Family 3-Pack.' },
          quantity: { type: Type.INTEGER, description: 'Item count in package: 1, 2, or 3.' },
          price: { type: Type.NUMBER, description: 'Total package price in BDT.' },
          compareAtPrice: { type: Type.NUMBER, description: 'Original price before bundle savings.' },
          badgeText: { type: Type.STRING, description: 'Short badge e.g. Most Popular, Best Savings.' },
          shippingLabel: { type: Type.STRING, description: 'e.g. Dhaka ৳80 / Free Nationwide Delivery.' },
          features: { type: Type.ARRAY, items: { type: Type.STRING } },
          isPopular: { type: Type.BOOLEAN },
        },
        required: ['name', 'quantity', 'price', 'badgeText', 'shippingLabel', 'features', 'isPopular'],
      },
    },
    proofMetrics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          value: { type: Type.STRING },
          label: { type: Type.STRING },
          context: { type: Type.STRING },
        },
        required: ['value', 'label', 'context'],
      },
    },
    capabilities: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          number: { type: Type.STRING },
          title: { type: Type.STRING },
          summary: { type: Type.STRING },
        },
        required: ['number', 'title', 'summary'],
      },
    },
    comparisonPoints: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          feature: { type: Type.STRING },
          standardOption: { type: Type.STRING },
          thisItem: { type: Type.STRING },
        },
        required: ['feature', 'standardOption', 'thisItem'],
      },
    },
    testimonials: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          roleLocation: { type: Type.STRING },
          quote: { type: Type.STRING },
          outcome: { type: Type.STRING },
        },
        required: ['name', 'roleLocation', 'quote', 'outcome'],
      },
    },
    faqs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
        },
        required: ['question', 'answer'],
      },
    },
    seoTitle: { type: Type.STRING, description: 'Search engine meta title between 45 and 60 characters.' },
    seoDescription: { type: Type.STRING, description: 'Search engine meta description between 110 and 155 characters.' },
  },
  required: [
    'inferredProductName',
    'inferredPrice',
    'suggestedTheme',
    'title',
    'slug',
    'heroEyebrow',
    'heroHeadline',
    'heroSubheadline',
    'primaryCtaLabel',
    'offerNotice',
    'flashCountdownHours',
    'heroSlides',
    'galleryCaptions',
    'pricingTiers',
    'proofMetrics',
    'capabilities',
    'comparisonPoints',
    'testimonials',
    'faqs',
    'seoTitle',
    'seoDescription',
  ],
};

const CODE_TO_PAGE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    inferredProductName: { type: Type.STRING, description: 'Product or campaign name extracted from the code.' },
    inferredPrice: { type: Type.NUMBER, description: 'Primary price integer extracted from code (or realistic default).' },
    inferredCompareAtPrice: { type: Type.NUMBER, description: 'Original regular price before discount (0 if none).' },
    suggestedTheme: { type: Type.STRING, description: 'daraz, obsidian, editorial, cobalt, or emerald.' },
    title: { type: Type.STRING, description: 'Internal campaign title for listing.' },
    slug: { type: Type.STRING, description: 'Lowercase ASCII slug with hyphens only.' },
    heroEyebrow: { type: Type.STRING },
    heroHeadline: { type: Type.STRING },
    heroSubheadline: { type: Type.STRING },
    primaryCtaLabel: { type: Type.STRING },
    offerNotice: { type: Type.STRING },
    seoTitle: { type: Type.STRING },
    seoDescription: { type: Type.STRING },
    pricingTiers: LANDING_PAGE_RESPONSE_SCHEMA.properties.pricingTiers,
    compiledHtml: {
      type: Type.STRING,
      description:
        'Complete standalone responsive HTML5 document (<!doctype html>...) faithful to the provided code/files, using Tailwind CDN (https://cdn.tailwindcss.com) and inline vanilla JS for sliders/tabs/FAQ interactions. Preserve visual layout, colors, typography, and sections accurately.',
    },
    assistantSummary: {
      type: Type.STRING,
      description: 'Short 1-2 sentence summary explaining how the uploaded/pasted code was converted into the live landing page.',
    },
  },
  required: [
    'inferredProductName',
    'inferredPrice',
    'suggestedTheme',
    'title',
    'slug',
    'heroHeadline',
    'pricingTiers',
    'seoTitle',
    'seoDescription',
    'compiledHtml',
    'assistantSummary',
  ],
};

function buildPricingTiers(rawTiers: any, basePrice: number, compareAtPrice?: number): LandingPagePricingTier[] {
  if (Array.isArray(rawTiers) && rawTiers.length > 0) {
    return rawTiers.slice(0, 3).map((t: any, idx: number) => {
      const qty = Math.max(1, Number(t.quantity || idx + 1));
      const defaultTierPrice =
        qty === 1 ? basePrice : qty === 2 ? Math.round(basePrice * 2 * 0.92) : Math.round(basePrice * 3 * 0.86);
      const tierPrice = Math.max(1, Number(t.price || defaultTierPrice));
      const tierCompare =
        Number(t.compareAtPrice || 0) > tierPrice
          ? Number(t.compareAtPrice)
          : Math.round((compareAtPrice || basePrice) * qty);
      return {
        id: `tier-${qty}-${idx + 1}`,
        name: String(t.name || `${qty}x Pack`).slice(0, 60),
        quantity: qty,
        price: tierPrice,
        compareAtPrice: tierCompare > tierPrice ? tierCompare : undefined,
        badgeText: String(t.badgeText || (idx === 1 ? 'Best Value' : 'Standard')).slice(0, 32),
        shippingLabel: String(t.shippingLabel || (qty >= 2 ? 'Free Express Delivery' : 'Dhaka ৳80 · Nationwide ৳130')).slice(0, 60),
        features:
          Array.isArray(t.features) && t.features.length > 0
            ? t.features.slice(0, 4).map((f: any) => String(f).slice(0, 80))
            : ['Official Sealed Box', '7-Day Replacement Warranty', 'Cash on Delivery Eligible'],
        isPopular: Boolean(t.isPopular ?? idx === 1),
      };
    });
  }
  return [
    {
      id: 'tier-1',
      name: 'Single Starter Pack',
      quantity: 1,
      price: basePrice,
      compareAtPrice,
      badgeText: 'Single Unit',
      shippingLabel: 'Dhaka ৳80 · Outside ৳130',
      features: ['1x Official Sealed Unit', '7-Day Replacement Warranty', 'Open-box COD verification'],
      isPopular: false,
    },
    {
      id: 'tier-2',
      name: 'Duo Combo Offer',
      quantity: 2,
      price: Math.round(basePrice * 2 * 0.92),
      compareAtPrice: Math.round((compareAtPrice || basePrice) * 2),
      badgeText: 'Most Popular',
      shippingLabel: 'Free Nationwide Delivery',
      features: ['2x Official Sealed Units', '8% Instant Combo Savings', 'Priority Same-Day Dhaka Dispatch'],
      isPopular: true,
    },
    {
      id: 'tier-3',
      name: 'Family / Gift 3-Pack',
      quantity: 3,
      price: Math.round(basePrice * 3 * 0.86),
      compareAtPrice: Math.round((compareAtPrice || basePrice) * 3),
      badgeText: 'Max Savings',
      shippingLabel: 'Free VIP Courier',
      features: ['3x Official Sealed Units', '14% Maximum Bundle Discount', 'Dedicated Support & Priority Warranty'],
      isPopular: false,
    },
  ];
}

export async function generateLandingPageWithAi(input: GenerateLandingPageInput): Promise<{
  draft: Omit<LandingPage, 'id' | 'viewsCount' | 'ordersCount' | 'revenueTotal' | 'createdAt' | 'updatedAt'>;
  modelUsed: string;
  assistantMessage?: string;
}> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const requireAiClient = () => {
    if (!apiKey) {
      throw new Error(
        'GEMINI_API_KEY is not configured. Set your Gemini API key in Settings > Secrets to run AI Studio generation.'
      );
    }
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  };
  const modelUsed = 'gemini-4-hydrogen';

  const linkedProduct = input.productId ? db.getProductById(input.productId) : undefined;
  const explicitName = String(input.itemName || linkedProduct?.name || '').trim();
  const explicitPrice =
    input.price && Number(input.price) > 0
      ? Number(input.price)
      : linkedProduct?.salePrice ?? linkedProduct?.price;
  const explicitCompare =
    input.compareAtPrice && Number(input.compareAtPrice) > 0
      ? Number(input.compareAtPrice)
      : linkedProduct?.salePrice && linkedProduct.price > linkedProduct.salePrice
      ? linkedProduct.price
      : undefined;

  const language: LandingPageLanguage = input.language || input.currentDraft?.language || 'en';
  const requestedTheme = input.theme;

  const cleanCodeFiles: LandingPageCodeFileInput[] = Array.isArray(input.codeFiles)
    ? input.codeFiles
        .filter((f) => f && f.name && typeof f.content === 'string' && f.content.trim())
        .slice(0, 6)
        .map((f) => ({
          name: String(f.name).slice(0, 100),
          language: f.language ? String(f.language).slice(0, 32) : undefined,
          content: String(f.content).slice(0, 80000),
        }))
    : [];

  const isFollowUpOnCodePage =
    Boolean(input.refinementInstruction && input.currentDraft?.renderMode === 'custom_code' && input.currentDraft?.customHtml);
  const inlineCodeDetected = looksLikeCodeInput(input.prompt);
  const isCodeWorkflow =
    cleanCodeFiles.length > 0 || inlineCodeDetected || isFollowUpOnCodePage || input.codeStrategy === 'exact_html' || input.codeStrategy === 'ai_compile';

  const primaryImage = normalizeImageUrl(
    input.productImage || linkedProduct?.images?.[0] || input.currentDraft?.productImage,
    DEFAULT_STUDIO_IMAGES[0]
  );
  const incomingGallery =
    Array.isArray(input.galleryImages) && input.galleryImages.length > 0
      ? input.galleryImages
      : linkedProduct?.images && linkedProduct.images.length > 0
      ? [...linkedProduct.images, ...DEFAULT_STUDIO_IMAGES]
      : [primaryImage, DEFAULT_STUDIO_IMAGES[1], DEFAULT_STUDIO_IMAGES[2], DEFAULT_STUDIO_IMAGES[3]];
  const cleanGallery = Array.from(
    new Set(incomingGallery.map((img, i) => normalizeImageUrl(img, DEFAULT_STUDIO_IMAGES[i % DEFAULT_STUDIO_IMAGES.length])).filter(Boolean))
  ).slice(0, 6);

  // =========================================================================
  // CODE-TO-LANDING-PAGE ENGINE (Uploaded Code Files / Pasted HTML, JSX, CSS)
  // =========================================================================
  if (isCodeWorkflow) {
    const directResult =
      input.codeStrategy !== 'ai_compile' && !isFollowUpOnCodePage
        ? isPureStandaloneHtmlOrCssJs(cleanCodeFiles, input.prompt)
        : { canDirectAssemble: false, assembledHtml: '', note: '' };

    // Path 1: Direct 1:1 HTML/CSS/JS assembly + Gemini metadata extraction (with local fallback)
    if (directResult.canDirectAssemble && directResult.assembledHtml.trim()) {
      const sanitizedHtml = sanitizeCustomLandingHtml(directResult.assembledHtml);
      const htmlExcerpt = directResult.assembledHtml.replace(/<style[\s\S]*?<\/style>/gi, '').slice(0, 12000);

      let parsed: any = {};
      let usedModelLabel = 'direct-html-assembler';
      if (apiKey) {
        try {
          const ai = requireAiClient();
          const metaResp = await ai.models.generateContent({
            model: modelUsed,
            contents: [
              `Extract metadata and structured checkout tiers matching this HTML landing page:`,
              explicitName ? `Explicit Product Name: ${explicitName}` : '',
              explicitPrice ? `Explicit Price BDT: ${explicitPrice}` : '',
              `HTML Source Excerpt:\n${htmlExcerpt}`,
            ]
              .filter(Boolean)
              .join('\n\n'),
            config: {
              systemInstruction:
                'Extract clean productName, price (integer BDT, default 2490 if absent), compareAtPrice, title, slug (lowercase ASCII hyphens), headline, pricingTiers (3 tiers matching product price), proofMetrics, capabilities, comparisonPoints, testimonials, faqs, and SEO fields accurately from the supplied HTML landing page.',
              responseMimeType: 'application/json',
              responseSchema: LANDING_PAGE_RESPONSE_SCHEMA,
            },
          });
          parsed = JSON.parse((metaResp.text || '{}').trim() || '{}');
          usedModelLabel = modelUsed;
        } catch {
          parsed = {};
        }
      }

      const titleMatch = directResult.assembledHtml.match(/<title[^>]*>([^<]{2,100})<\/title>/i);
      const h1Match = directResult.assembledHtml.match(/<h1[^>]*>([\s\S]{2,120}?)<\/h1>/i);
      const localTitle = (titleMatch?.[1] || h1Match?.[1]?.replace(/<[^>]+>/g, '') || '').trim();
      const priceMatch = directResult.assembledHtml.match(/(?:৳|BDT|Tk\.?)\s*([0-9][0-9,]{1,6})/i);
      const localPrice = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : 0;

      const itemName = String(
        explicitName || parsed.inferredProductName || localTitle || input.currentDraft?.productName || 'Custom Code Landing Page'
      ).trim();
      const basePrice = Math.max(1, Number(explicitPrice || parsed.inferredPrice || localPrice || input.currentDraft?.price || 2490));
      const compareAtPriceRaw = Number(explicitCompare || parsed.inferredCompareAtPrice || 0);
      const compareAtPrice = compareAtPriceRaw > basePrice ? compareAtPriceRaw : undefined;
      const validThemes: LandingPageTheme[] = ['daraz', 'obsidian', 'editorial', 'cobalt', 'emerald'];
      const theme: LandingPageTheme =
        requestedTheme || (validThemes.includes(parsed.suggestedTheme) ? parsed.suggestedTheme : 'daraz');

      const draft: Omit<LandingPage, 'id' | 'viewsCount' | 'ordersCount' | 'revenueTotal' | 'createdAt' | 'updatedAt'> = {
        slug: slugifyTitle(parsed.slug || itemName),
        status: input.currentDraft?.status || 'draft',
        title: String(parsed.title || itemName).slice(0, 120),
        aiPrompt: input.prompt.trim().slice(0, 1200),
        language,
        theme,
        renderMode: 'custom_code',
        customHtml: sanitizedHtml,
        showNativeOrderForm: input.currentDraft?.showNativeOrderForm !== undefined ? input.currentDraft.showNativeOrderForm : true,
        sourceFiles:
          cleanCodeFiles.length > 0
            ? cleanCodeFiles.map((f) => ({ name: f.name, language: f.language, size: f.content.length }))
            : [{ name: 'pasted-code.html', language: 'html', size: directResult.assembledHtml.length }],
        linkedProductId: linkedProduct?.id || input.currentDraft?.linkedProductId,
        productName: itemName,
        productImage: primaryImage,
        galleryImages: cleanGallery,
        galleryCaptions: Array.isArray(parsed.galleryCaptions) ? parsed.galleryCaptions.slice(0, 6) : [],
        price: basePrice,
        compareAtPrice,
        sku: String(input.sku || linkedProduct?.sku || input.currentDraft?.sku || `LP-${Date.now().toString().slice(-5)}`),
        heroEyebrow: String(parsed.heroEyebrow || 'Featured Edition').slice(0, 90),
        heroHeadline: String(parsed.heroHeadline || itemName).slice(0, 140),
        heroSubheadline: String(parsed.heroSubheadline || '').slice(0, 340),
        primaryCtaLabel: String(parsed.primaryCtaLabel || 'Order Now with COD').slice(0, 60),
        offerNotice: String(parsed.offerNotice || 'Cash on Delivery · 7-Day Replacement Warranty').slice(0, 220),
        flashCountdownHours: Math.min(48, Math.max(2, Number(parsed.flashCountdownHours || 16))),
        heroSlides: [],
        pricingTiers: buildPricingTiers(parsed.pricingTiers, basePrice, compareAtPrice),
        proofMetrics: Array.isArray(parsed.proofMetrics) ? parsed.proofMetrics.slice(0, 4) : [],
        capabilities: Array.isArray(parsed.capabilities) ? parsed.capabilities.slice(0, 4) : [],
        comparisonPoints: Array.isArray(parsed.comparisonPoints) ? parsed.comparisonPoints.slice(0, 5) : [],
        testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials.slice(0, 3) : [],
        faqs: Array.isArray(parsed.faqs) ? parsed.faqs.slice(0, 6) : [],
        seo: {
          title: String(parsed.seoTitle || `${itemName} | SuzitMart`).slice(0, 75),
          description: String(parsed.seoDescription || parsed.heroSubheadline || itemName).slice(0, 165),
          ogImage: primaryImage,
        },
        generatedByAi: true,
        aiModel: usedModelLabel,
      };

      return {
        draft,
        modelUsed: usedModelLabel,
        assistantMessage: `Created exact-fidelity landing page "${draft.productName}" directly from your HTML/CSS/JS code (${cleanCodeFiles.length || 1} source) with live preview & COD checkout connected.`,
      };
    }

    const ai = requireAiClient();

    // Path 2: Gemini AI Code Compiler (React/JSX/TSX/Vue/CSS/Snippets or Follow-up Code Edits)
    const filesBundleText = cleanCodeFiles
      .map((f, idx) => `--- FILE ${idx + 1}: ${f.name} (${f.language || 'code'}) ---\n${f.content}`)
      .join('\n\n');

    const compilerPrompt = [
      explicitName ? `Explicit Product Name: ${explicitName}` : '',
      explicitPrice ? `Explicit Offer Price BDT: ${explicitPrice}` : '',
      explicitCompare ? `Explicit Regular Price BDT: ${explicitCompare}` : '',
      linkedProduct ? `Catalog Specs: ${linkedProduct.shortDescription} ${linkedProduct.description}` : '',
      `Language Preference: ${language}`,
      input.prompt.trim() ? `Admin Instruction / Prompt:\n${input.prompt.trim().slice(0, 45000)}` : '',
      filesBundleText ? `Uploaded Code Files:\n${filesBundleText.slice(0, 75000)}` : '',
      isFollowUpOnCodePage && input.currentDraft?.customHtml
        ? `Current Landing Page HTML to Modify:\n${input.currentDraft.customHtml.slice(0, 75000)}\n\nFollow-Up Change Requested: ${input.refinementInstruction}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const compilerSystem = `You are an expert Frontend Code Compiler & Landing Page Architect for SuzitMart.
The admin has provided source code or code files (HTML, CSS, JS, Tailwind, React JSX/TSX, TypeScript components, or design snippets), possibly with modification instructions.
Your job:
1. Compile/convert the provided code faithfully into a COMPLETE, standalone, responsive HTML5 document (\`compiledHtml\`) starting with \`<!doctype html>\`.
2. Preserve the EXACT visual layout, color palette, typography, CSS/Tailwind classes, spacing, animations, sliders/carousels, accordions, cards, and copy from the supplied code/files—while applying any explicit prompt changes requested by the admin.
3. If the supplied code uses React JSX (\`className\`, \`onClick={...}\`, \`useState\`, \`.map(...)\`), convert EVERY component & dynamic list cleanly into plain HTML + Tailwind CDN (\`<script src="https://cdn.tailwindcss.com"></script>\`) + clean vanilla JavaScript so interactive sliders, tabs, image switchers, and FAQ accordions work 100% natively in the browser!
4. Ensure responsive mobile-first design (no horizontal overflow) and keep any valid \`https://\` or \`/assets/...\` image URLs intact. If relative local image paths are missing, use \`${primaryImage}\` or \`/assets/images/lp_studio_lifestyle_banner.jpg\`.
5. Wire primary CTA buttons ("Order Now", "Buy Now", etc.) with \`href="#lp-order-form"\` or \`data-order="1"\` so clicking them scrolls to SuzitMart's express Cash-on-Delivery form.
6. Also return structured metadata (\`inferredProductName\`, \`inferredPrice\`, \`title\`, \`slug\`, \`pricingTiers\`, \`seoTitle\`, \`seoDescription\`, \`assistantSummary\`).`;

    const compileResp = await ai.models.generateContent({
      model: modelUsed,
      contents: compilerPrompt,
      config: {
        systemInstruction: compilerSystem,
        responseMimeType: 'application/json',
        responseSchema: CODE_TO_PAGE_RESPONSE_SCHEMA,
      },
    });

    const compileText = (compileResp.text || '').trim();
    if (!compileText) {
      throw new Error('Gemini returned an empty response while compiling the code. Please try again.');
    }

    const parsed = JSON.parse(compileText);
    const compiledHtml = sanitizeCustomLandingHtml(String(parsed.compiledHtml || ''));
    if (!compiledHtml) {
      throw new Error('Compiled HTML output was empty. Please verify your code or prompt.');
    }

    const itemName = String(
      explicitName || parsed.inferredProductName || input.currentDraft?.productName || 'Compiled Code Landing Page'
    ).trim();
    const basePrice = Math.max(1, Number(explicitPrice || parsed.inferredPrice || input.currentDraft?.price || 2490));
    const compareAtPriceRaw = Number(
      explicitCompare || parsed.inferredCompareAtPrice || input.currentDraft?.compareAtPrice || 0
    );
    const compareAtPrice = compareAtPriceRaw > basePrice ? compareAtPriceRaw : undefined;
    const validThemes: LandingPageTheme[] = ['daraz', 'obsidian', 'editorial', 'cobalt', 'emerald'];
    const theme: LandingPageTheme =
      requestedTheme || (validThemes.includes(parsed.suggestedTheme) ? parsed.suggestedTheme : input.currentDraft?.theme || 'daraz');

    const draft: Omit<LandingPage, 'id' | 'viewsCount' | 'ordersCount' | 'revenueTotal' | 'createdAt' | 'updatedAt'> = {
      slug: slugifyTitle(parsed.slug || input.currentDraft?.slug || itemName),
      status: input.currentDraft?.status || 'draft',
      title: String(parsed.title || input.currentDraft?.title || `${itemName} Landing Page`).slice(0, 120),
      aiPrompt: (input.refinementInstruction || input.prompt).trim().slice(0, 1200),
      language,
      theme,
      renderMode: 'custom_code',
      customHtml: compiledHtml,
      showNativeOrderForm:
        input.currentDraft?.showNativeOrderForm !== undefined ? input.currentDraft.showNativeOrderForm : true,
      sourceFiles:
        cleanCodeFiles.length > 0
          ? cleanCodeFiles.map((f) => ({ name: f.name, language: f.language, size: f.content.length }))
          : input.currentDraft?.sourceFiles || [{ name: 'inline-code', language: 'code', size: input.prompt.length }],
      linkedProductId: linkedProduct?.id || input.currentDraft?.linkedProductId,
      productName: itemName,
      productImage: primaryImage,
      galleryImages: cleanGallery,
      galleryCaptions: input.currentDraft?.galleryCaptions || [],
      price: basePrice,
      compareAtPrice,
      sku: String(input.sku || linkedProduct?.sku || input.currentDraft?.sku || `LP-${Date.now().toString().slice(-5)}`),
      heroEyebrow: String(parsed.heroEyebrow || input.currentDraft?.heroEyebrow || 'Featured Release').slice(0, 90),
      heroHeadline: String(parsed.heroHeadline || itemName).slice(0, 140),
      heroSubheadline: String(parsed.heroSubheadline || input.currentDraft?.heroSubheadline || '').slice(0, 340),
      primaryCtaLabel: String(parsed.primaryCtaLabel || 'Order Now with COD').slice(0, 60),
      offerNotice: String(parsed.offerNotice || 'Dhaka 24h express delivery · Cash on Delivery').slice(0, 220),
      flashCountdownHours: input.currentDraft?.flashCountdownHours || 16,
      heroSlides: input.currentDraft?.heroSlides || [],
      pricingTiers: buildPricingTiers(parsed.pricingTiers, basePrice, compareAtPrice),
      proofMetrics: input.currentDraft?.proofMetrics || [],
      capabilities: input.currentDraft?.capabilities || [],
      comparisonPoints: input.currentDraft?.comparisonPoints || [],
      testimonials: input.currentDraft?.testimonials || [],
      faqs: input.currentDraft?.faqs || [],
      seo: {
        title: String(parsed.seoTitle || `${itemName} | SuzitMart`).slice(0, 75),
        description: String(parsed.seoDescription || parsed.heroSubheadline || itemName).slice(0, 165),
        ogImage: primaryImage,
      },
      generatedByAi: true,
      aiModel: modelUsed,
    };

    return {
      draft,
      modelUsed,
      assistantMessage: String(
        parsed.assistantSummary ||
          `Compiled your code into responsive live page "${draft.productName}" (${cleanCodeFiles.length || 1} source).`
      ),
    };
  }

  // =========================================================================
  // STANDARD PROMPT-TO-STRUCTURED-FUNNEL ENGINE (Daraz Responsive Sections)
  // =========================================================================
  const languageDirective =
    language === 'bn'
      ? 'Write all customer-facing copy (heroSlides, galleryCaptions, pricingTiers, eyebrow, headline, subheadline, CTA, metrics, capabilities, comparison rows, testimonials, FAQs, and SEO meta) in natural, persuasive Bangladeshi Bengali (বাংলা), keeping technical model numbers and prices in clean digits (e.g., ৳2,990).'
      : language === 'bilingual'
      ? 'Write crisp English headlines paired with clear Bangladeshi Bengali explanations where natural for high-converting Dhaka/Bangladesh shoppers (just like top Daraz BD campaign banners).'
      : 'Write crisp, plain-English commercial copy with concrete benefits and zero generic SaaS buzzwords like "supercharge", "empower", "unlock", or "elevate".';

  const contextBlock = [
    `Storefront: SuzitMart (Bangladesh E-Commerce — Daraz-style mobile-first conversion funnel, Dhaka 12-24h delivery ৳80, Outside Dhaka 48-72h ৳130, 7-Day Replacement Warranty, Cash on Delivery / bKash / Nagad / Card).`,
    explicitName ? `Provided Item Name: ${explicitName}` : 'No explicit item name typed — extract exact item name cleanly from the Admin Prompt.',
    explicitPrice ? `Provided Offer Price: ৳${explicitPrice}` : 'If price is mentioned in prompt use it, otherwise set a realistic Bangladesh market BDT price.',
    explicitCompare ? `Provided Regular Price: ৳${explicitCompare}` : '',
    linkedProduct ? `Catalog Category: ${linkedProduct.categoryName} | Brand: ${linkedProduct.brandName}` : '',
    linkedProduct ? `Catalog Specs/Details: ${linkedProduct.shortDescription} ${linkedProduct.description}` : '',
    `Admin Prompt / Campaign Brief: ${input.prompt.trim()}`,
    input.refinementInstruction && input.currentDraft
      ? `Follow-Up AI Studio Refinement Instruction: ${input.refinementInstruction.trim()}
Current Landing Page State JSON Summary:
- Product: ${input.currentDraft.productName || ''} (৳${input.currentDraft.price || ''})
- Headline: ${input.currentDraft.heroHeadline || ''}
- Theme: ${input.currentDraft.theme || ''}
- Existing Slides Count: ${(input.currentDraft.heroSlides || []).length}
- Existing Pricing Tiers: ${(input.currentDraft.pricingTiers || []).map((t) => `${t.name} (৳${t.price})`).join(', ')}
Apply the follow-up refinement faithfully across all relevant sections without losing working product details.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const systemInstruction = `You are SuzitMart's Senior AI Studio Conversion Architect and Landing Page Builder.
When the admin writes any prompt (even a short Banglish or Bengali prompt), generate a COMPLETE, mobile-responsive, Daraz-grade e-commerce landing page blueprint ready to publish immediately.
Requirements:
1. ${languageDirective}
2. Populate 3 distinct heroSlides for the animated banner carousel: Slide 1 = Primary product launch/offer with full value details; Slide 2 = Key standout specs + authenticity warranty; Slide 3 = Flash discount / combo deal / Cash-on-Delivery express speed. Keep each slide readable cleanly on smartphone screens.
3. Populate 4 galleryCaptions describing product overview, ergonomic/detail view, lifestyle daily use, and factory-sealed box contents.
4. Populate 3 pricingTiers (quantity 1 Single Pack, quantity 2 Best-Value Combo Pack with discount, quantity 3 Family/Corporate Gift Pack with free nationwide delivery). Ensure bundle prices reflect genuine multi-unit savings.
5. Include exactly 4 proofMetrics, 4 numbered capabilities ("01" to "04"), 4 comparisonPoints ("Standard Market Listing" vs the product), 3 authentic Bangladeshi buyer testimonials, and 4 practical FAQs.
6. Set suggestedTheme to one of: daraz, obsidian, editorial, cobalt, emerald (choose "daraz" when vibrant festival/marketplace energy or Daraz-style mobile commerce is requested).
7. Keep URL slug strictly lowercase ASCII letters, digits, and hyphens.`;

  const ai = requireAiClient();
  const response = await ai.models.generateContent({
    model: modelUsed,
    contents: contextBlock,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: LANDING_PAGE_RESPONSE_SCHEMA,
    },
  });

  const rawText = (response.text || '').trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response. Please try refining your prompt.');
  }

  const parsed = JSON.parse(rawText);
  const itemName = String(
    explicitName || parsed.inferredProductName || input.currentDraft?.productName || 'SuzitMart Featured Item'
  ).trim();
  const basePrice = Math.max(
    1,
    Number(explicitPrice || parsed.inferredPrice || input.currentDraft?.price || 2490)
  );
  const compareAtPriceRaw = Number(
    explicitCompare || parsed.inferredCompareAtPrice || input.currentDraft?.compareAtPrice || 0
  );
  const compareAtPrice = compareAtPriceRaw > basePrice ? compareAtPriceRaw : undefined;
  const sku = String(
    input.sku || linkedProduct?.sku || input.currentDraft?.sku || `LP-${Date.now().toString().slice(-5)}`
  ).trim();

  const validThemes: LandingPageTheme[] = ['daraz', 'obsidian', 'editorial', 'cobalt', 'emerald'];
  const aiTheme = validThemes.includes(parsed.suggestedTheme) ? (parsed.suggestedTheme as LandingPageTheme) : 'daraz';
  const theme: LandingPageTheme = requestedTheme || input.currentDraft?.theme || aiTheme;

  const heroSlides: LandingPageHeroSlide[] =
    Array.isArray(parsed.heroSlides) && parsed.heroSlides.length > 0
      ? parsed.heroSlides.slice(0, 4).map((s: any, idx: number) => ({
          badgeText: String(s.badgeText || 'Official Offer').slice(0, 40),
          headline: String(s.headline || parsed.heroHeadline || itemName).slice(0, 120),
          subheadline: String(s.subheadline || parsed.heroSubheadline || '').slice(0, 260),
          imageUrl: cleanGallery[idx % cleanGallery.length] || primaryImage,
          ctaLabel: String(s.ctaLabel || parsed.primaryCtaLabel || 'Order Now with COD').slice(0, 50),
          highlightNote: String(s.highlightNote || '7-Day Replacement · Cash on Delivery').slice(0, 80),
        }))
      : [
          {
            badgeText: 'Official Launch Offer',
            headline: String(parsed.heroHeadline || itemName).slice(0, 120),
            subheadline: String(parsed.heroSubheadline || '').slice(0, 260),
            imageUrl: primaryImage,
            ctaLabel: String(parsed.primaryCtaLabel || 'Order Now with COD').slice(0, 50),
            highlightNote: 'Dhaka 24h Express · Inspect Parcel Before Payment',
          },
          {
            badgeText: 'Verified Quality',
            headline: `${itemName} Built for Everyday Excellence`,
            subheadline: String(parsed.offerNotice || 'Official SuzitMart warranty with serialized invoice coverage.').slice(0, 260),
            imageUrl: cleanGallery[1] || primaryImage,
            ctaLabel: 'Claim Offer Now',
            highlightNote: '7-Day Easy Replacement Guarantee',
          },
          {
            badgeText: 'Combo Savings',
            headline: 'Save Extra on 2x & 3x Bundle Packs',
            subheadline: 'Unlock instant combo discounts and free nationwide courier delivery on multi-unit packs.',
            imageUrl: cleanGallery[2] || primaryImage,
            ctaLabel: 'View Bundle Prices',
            highlightNote: 'bKash · Nagad · Cash on Delivery',
          },
        ];

  const pricingTiers = buildPricingTiers(parsed.pricingTiers, basePrice, compareAtPrice);
  const safeSlug = slugifyTitle(parsed.slug || itemName);

  const draft: Omit<LandingPage, 'id' | 'viewsCount' | 'ordersCount' | 'revenueTotal' | 'createdAt' | 'updatedAt'> = {
    slug: safeSlug,
    status: input.currentDraft?.status || 'draft',
    title: String(parsed.title || `${itemName} Campaign`).slice(0, 120),
    aiPrompt: input.prompt.trim(),
    language,
    theme,
    renderMode: 'structured',
    linkedProductId: linkedProduct?.id || input.currentDraft?.linkedProductId,
    productName: itemName,
    productImage: primaryImage,
    galleryImages: cleanGallery,
    galleryCaptions: Array.isArray(parsed.galleryCaptions)
      ? parsed.galleryCaptions.slice(0, 6).map((c: any) => String(c).slice(0, 80))
      : ['Front studio angle', 'Active lifestyle view', 'Precision hardware finish', 'Complete sealed box contents'],
    price: basePrice,
    compareAtPrice,
    sku,
    heroEyebrow: String(parsed.heroEyebrow || 'Official SuzitMart Edition').slice(0, 90),
    heroHeadline: String(parsed.heroHeadline || itemName).slice(0, 140),
    heroSubheadline: String(parsed.heroSubheadline || '').slice(0, 340),
    primaryCtaLabel: String(parsed.primaryCtaLabel || 'Order Now with COD').slice(0, 60),
    offerNotice: String(
      parsed.offerNotice || 'Dhaka 24h express delivery · 7-day replacement warranty · Cash on Delivery available.'
    ).slice(0, 220),
    flashCountdownHours: Math.min(48, Math.max(2, Number(parsed.flashCountdownHours || 16))),
    heroSlides,
    pricingTiers,
    proofMetrics: Array.isArray(parsed.proofMetrics) ? parsed.proofMetrics.slice(0, 4) : [],
    capabilities: Array.isArray(parsed.capabilities)
      ? parsed.capabilities.slice(0, 4).map((c: any, idx: number) => ({
          number: String(c.number || `0${idx + 1}`).slice(0, 4),
          title: String(c.title || '').slice(0, 90),
          summary: String(c.summary || '').slice(0, 320),
        }))
      : [],
    comparisonPoints: Array.isArray(parsed.comparisonPoints) ? parsed.comparisonPoints.slice(0, 5) : [],
    testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials.slice(0, 3) : [],
    faqs: Array.isArray(parsed.faqs) ? parsed.faqs.slice(0, 6) : [],
    seo: {
      title: String(parsed.seoTitle || `${itemName} | SuzitMart`).slice(0, 75),
      description: String(parsed.seoDescription || parsed.heroSubheadline || itemName).slice(0, 165),
      ogImage: primaryImage,
    },
    generatedByAi: true,
    aiModel: modelUsed,
  };

  return { draft, modelUsed };
}
