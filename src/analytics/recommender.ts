import {
  EnergyLevel,
  GoalType,
  OutlineStep,
  OutputLanguage,
  PostFormat,
  PostRecord,
  ProductionStep,
  RejectionReason,
  TimeBudgetMinutes,
} from "@/domain/types";
import {
  ComparisonEvidence,
  evaluateFormatComparison,
  filterPostsByAccount,
  FormatGroupStats,
  MIN_EXPLORATORY_SAMPLE_SIZE,
} from "./comparability";
import { analyzePostingTimeWindow, PostingTimeAnalysis } from "./timeWindow";
import { buildLegacyTopFiveBaseline, LegacyTopFiveBaseline } from "./baselineLegacy";
import { formatPct, formatPpDelta } from "./metrics";

export interface RecommendationRequest {
  accountId: string;
  accountTimezone: string;
  goal: GoalType;
  timeBudgetMinutes: TimeBudgetMinutes;
  energyLevel: EnergyLevel | null;
  topicFocus: string | null;
  outputLanguage: OutputLanguage;
  rejectedIds?: string[];
  rejectionReasons?: RejectionReason[];
}

export interface ContentRecommendation {
  id: string;
  optionIndex: number;
  isPrimaryDataLeader: boolean;
  isExploratoryOnly: boolean;
  format: PostFormat;
  topic: string;
  goal: GoalType;
  language: OutputLanguage;
  title: string;
  angleLabel: string;
  openingHook: string;
  closingCta: string;
  estimatedMinutes: number;
  outlineSteps: OutlineStep[];
  productionSteps: ProductionStep[];
  whySummary: string;
  effortFitNote: string;
  hypothesis: string;
  evidence: ComparisonEvidence;
  postingTime: PostingTimeAnalysis;
  legacyBaseline: LegacyTopFiveBaseline;
  selectedFormatStats: FormatGroupStats | null;
  comparatorFormatStats: FormatGroupStats | null;
}

export interface RecommendationPlanResult {
  active: ContentRecommendation;
  alternatives: ContentRecommendation[];
  allCandidatesCount: number;
}

const FORMAT_EFFORT_MINUTES: Record<PostFormat, { compact: number; standard: number; full: number }> = {
  Image: { compact: 15, standard: 20, full: 30 },
  Carousel: { compact: 15, standard: 28, full: 45 },
  Reel: { compact: 15, standard: 30, full: 55 },
};

function isStudyTopic(topic: string): boolean {
  const lower = topic.toLocaleLowerCase("tr-TR");
  return (
    lower.includes("study") ||
    lower.includes("exam") ||
    lower.includes("ders") ||
    lower.includes("sınav") ||
    lower.includes("sinav") ||
    lower.includes("revision") ||
    lower.includes("okul") ||
    lower.includes("öğren")
  );
}

function estimateMinutesForPlan(
  format: PostFormat,
  budget: TimeBudgetMinutes,
  energy: EnergyLevel | null,
): number {
  const profile = FORMAT_EFFORT_MINUTES[format];
  if (budget === 15) return profile.compact;
  if (budget === 30) {
    if (energy === "low" && format === "Carousel") return 25;
    if (energy === "low" && format === "Reel") return 25;
    return Math.min(30, profile.standard);
  }
  return Math.min(budget, profile.full);
}

function buildDynamicTitleAndHook(params: {
  format: PostFormat;
  topic: string;
  goal: GoalType;
  timeBudgetMinutes: TimeBudgetMinutes;
  language: OutputLanguage;
  variantIndex: number;
}): {
  title: string;
  angleLabel: string;
  openingHook: string;
  closingCta: string;
  outlineSteps: OutlineStep[];
  productionSteps: ProductionStep[];
} {
  const { format, topic, goal, timeBudgetMinutes, language, variantIndex } = params;
  const study = isStudyTopic(topic);
  const slideCount = timeBudgetMinutes === 15 ? 3 : 5;

  if (format === "Carousel") {
    if (language === "tr") {
      const title =
        study && goal === "saves" && variantIndex === 0
          ? slideCount === 5
            ? "Sınavdan önce kontrol ettiğim 5 şey"
            : "Sınavdan önce kontrol ettiğim 3 şey"
          : goal === "saves"
            ? `${topic}: Kaydedip dönebileceğin ${slideCount} adımlık kontrol listesi`
            : goal === "comments"
              ? `${topic} hakkında en çok takılınan ${slideCount} nokta (hangisi sende var?)`
              : `${topic} ile uğraşan arkadaşına göndermelik ${slideCount} pratik not`;

      const openingHook =
        study && goal === "saves" && variantIndex === 0
          ? "Sınava girmeden son akşam paniklememek için masadan kalkmadan bu 5 maddeyi tek tek işaretliyorum."
          : goal === "saves"
            ? `${topic} konusunda her seferinde baştan düşünmemek için bu ${slideCount} maddelik akışı kaydet.`
            : goal === "comments"
              ? `${topic} sürecinde çoğu kişi aynı 2. adımda tıkanıyor — sende en çok hangisi oluyor?`
              : `${topic} konusunda aynı soruyu soran biri varsa bunu direkt ona gönder.`;

      const closingCta =
        goal === "saves"
          ? "Bir sonraki çalışmandan önce açıp hızlıca işaretlemek için bu gönderiyi kaydet."
          : goal === "comments"
            ? "Sende en çok hangi madde eksik kalıyor? Numarasını yoruma yaz."
            : "Bu hafta birlikte hazırlandığın bir arkadaşına gönder.";

      const outlineSteps: OutlineStep[] =
        slideCount === 5
          ? study && goal === "saves" && variantIndex === 0
            ? [
                {
                  stepNumber: 1,
                  label: "Slayt 1 — Kapak ve açılış",
                  purpose: "Merak uyandıran net vaat: “Sınavdan önce kontrol ettiğim 5 şey” + kaydırmaya teşvik.",
                  minutes: 4,
                },
                {
                  stepNumber: 2,
                  label: "Slayt 2 — Konu haritası & zayıf başlıklar",
                  purpose: "Tüm müfredatı değil, en yüksek ağırlıklı 2–3 eksik konuyu tek sayfada işaretleme.",
                  minutes: 4,
                },
                {
                  stepNumber: 3,
                  label: "Slayt 3 — Aktif tekrar & örnek soru testi",
                  purpose: "Not okumak yerine defteri kapatıp 15 dakikalık mini testle gerçek açığı görme.",
                  minutes: 4,
                },
                {
                  stepNumber: 4,
                  label: "Slayt 4 — Zaman ve sınav lojistiği",
                  purpose: "Süre dağılımı, kalem/belge/uyku kontrolüyle son gün stresini azaltma.",
                  minutes: 4,
                },
                {
                  stepNumber: 5,
                  label: "Slayt 5 — Tek ekran özet + Kaydetme çağrısı",
                  purpose: "5 maddenin ekran görüntüsüne uygun özet listesi ve net kaydetme CTA'sı.",
                  minutes: 4,
                },
              ]
            : [
                {
                  stepNumber: 1,
                  label: "Slayt 1 — Kapak kancası",
                  purpose: `${topic} ile ilgili somut problemi ve bu ${slideCount} slaytın vaadini tek cümlede ver.`,
                  minutes: 4,
                },
                {
                  stepNumber: 2,
                  label: "Slayt 2 — En sık yapılan hata / başlangıç noktası",
                  purpose: "İzleyicinin “tam benlik” diyeceği başlangıç sürtünmesini kısa örnekle göster.",
                  minutes: 4,
                },
                {
                  stepNumber: 3,
                  label: "Slayt 3 — Uygulanabilir 1. ve 2. adım",
                  purpose: "Karmaşık teori yerine hemen uygulanacak somut iki adımı madde madde yaz.",
                  minutes: 4,
                },
                {
                  stepNumber: 4,
                  label: "Slayt 4 — Hızlı kontrol veya mini örnek",
                  purpose: "Önce/sonra veya 5 dakikalık uygulama örneğiyle güvenilirlik sağla.",
                  minutes: 4,
                },
                {
                  stepNumber: 5,
                  label: "Slayt 5 — Özet kart + Hedef çağrısı",
                  purpose: "Tüm adımları tek bakışta özetle ve hedefe uygun tek bir çağrı (CTA) ekle.",
                  minutes: 4,
                },
              ]
          : [
              {
                stepNumber: 1,
                label: "Slayt 1 — Kısa kapak vaadi",
                purpose: `${topic} için 3 maddelik hızlı kontrol listesini net başlıkla aç.`,
                minutes: 3,
              },
              {
                stepNumber: 2,
                label: "Slayt 2 — 3 somut adım",
                purpose: "Her biri tek satırlık, hemen uygulanabilir 3 kontrol maddesini sade biçimde listele.",
                minutes: 5,
              },
              {
                stepNumber: 3,
                label: "Slayt 3 — Özet + CTA",
                purpose: "Tek cümlelik sonuç ve hedefe yönelik tek bir etkileşim çağrısı ekle.",
                minutes: 3,
              },
            ];

      const productionSteps: ProductionStep[] =
        timeBudgetMinutes === 15
          ? [
              { label: "3 slaytın başlık ve maddelerini taslakta netleştir", minutes: 4, done: false },
              { label: "Tek şablonla 3 sade metin slaytı hazırla", minutes: 8, done: false },
              { label: "Açıklamayı son kez oku, CTA'yı kontrol et ve paylaş", minutes: 3, done: false },
            ]
          : [
              { label: "5 slaytın tek cümlelik ana fikrini ve açılış başlığını yaz", minutes: 5, done: false },
              { label: "Kayıtlı slayt şablonunda 5 kartı büyük, okunaklı tipografiyle doldur", minutes: 15, done: false },
              { label: "Slayt 5 özet kartını ve açıklama CTA'sını hedefe göre kontrol et", minutes: 5, done: false },
              { label: "Önizleme yap, kapak okunurluğunu kontrol et ve paylaş/planla", minutes: 5, done: false },
            ];

      return {
        title,
        angleLabel: `${slideCount} slaytlık kontrol listesi`,
        openingHook,
        closingCta,
        outlineSteps,
        productionSteps,
      };
    }

    // English Carousel
    const title =
      study && goal === "saves" && variantIndex === 0
        ? slideCount === 5
          ? "5 things I check before an exam"
          : "3 things I check before an exam"
        : goal === "saves"
          ? `${topic}: ${slideCount}-step checklist worth saving`
          : goal === "comments"
            ? `${slideCount} common ${topic} bottlenecks (which one hits you?)`
            : `${slideCount} quick ${topic} reminders to send a friend`;

    const openingHook =
      study && goal === "saves" && variantIndex === 0
        ? "Before closing my books the night before an exam, I run through these 5 quick checks so nothing catches me off guard."
        : goal === "saves"
          ? `Save this ${slideCount}-slide ${topic} checklist so you don't have to rebuild your workflow from scratch.`
          : goal === "comments"
            ? `Most people stall on step 2 of ${topic} — which slide feels most familiar right now?`
            : `Send this ${slideCount}-slide ${topic} breakdown to someone working through the same week.`;

    const closingCta =
      goal === "saves"
        ? "Save this post so you can run through the checklist before your next session."
        : goal === "comments"
          ? "Comment the step number that slows you down the most."
          : "Share this with one person who needs this checklist today.";

    const outlineSteps: OutlineStep[] =
      slideCount === 5
        ? study && goal === "saves" && variantIndex === 0
          ? [
              {
                stepNumber: 1,
                label: "Slide 1 — Cover Hook",
                purpose: "Clear save-worthy promise: '5 things I check before an exam' with high-contrast headline.",
                minutes: 4,
              },
              {
                stepNumber: 2,
                label: "Slide 2 — High-weight weak topics",
                purpose: "Mark the 2–3 highest-impact gaps instead of re-reading every page.",
                minutes: 4,
              },
              {
                stepNumber: 3,
                label: "Slide 3 — Closed-book active recall test",
                purpose: "15-minute timed self-quiz to separate real recall from passive familiarity.",
                minutes: 4,
              },
              {
                stepNumber: 4,
                label: "Slide 4 — Exam logistics & timing plan",
                purpose: "Check question pacing, materials, and sleep cut-off time to cut last-minute friction.",
                minutes: 4,
              },
              {
                stepNumber: 5,
                label: "Slide 5 — One-screen summary + Save CTA",
                purpose: "Compact 5-bullet recap built for bookmarking plus one direct save prompt.",
                minutes: 4,
              },
            ]
          : [
              {
                stepNumber: 1,
                label: "Slide 1 — Cover Hook",
                purpose: `State the concrete ${topic} promise and why it's worth swiping.`,
                minutes: 4,
              },
              {
                stepNumber: 2,
                label: "Slide 2 — The core friction point",
                purpose: "Name the exact mistake or bottleneck viewers immediately recognize.",
                minutes: 4,
              },
              {
                stepNumber: 3,
                label: "Slide 3 — Actionable steps 1 & 2",
                purpose: "Give two concise, concrete actions with no filler.",
                minutes: 4,
              },
              {
                stepNumber: 4,
                label: "Slide 4 — Quick proof or mini-example",
                purpose: "Show a real 5-minute before/after or concrete checklist item.",
                minutes: 4,
              },
              {
                stepNumber: 5,
                label: "Slide 5 — Summary card + Goal CTA",
                purpose: "Recap all points on one bookmarkable screen and ask for one clear action.",
                minutes: 4,
              },
            ]
        : [
            {
              stepNumber: 1,
              label: "Slide 1 — Compact Cover Hook",
              purpose: `Open with a sharp 3-point promise on ${topic}.`,
              minutes: 3,
            },
            {
              stepNumber: 2,
              label: "Slide 2 — The 3 concise checks",
              purpose: "Put all three actionable checks in crisp one-line bullets.",
              minutes: 5,
            },
            {
              stepNumber: 3,
              label: "Slide 3 — Takeaway + Single CTA",
              purpose: "Close with one takeaway sentence and a goal-matched CTA.",
              minutes: 3,
            },
          ];

    const productionSteps: ProductionStep[] =
      timeBudgetMinutes === 15
        ? [
            { label: "Tighten the 3 slide headlines in Draft Studio", minutes: 4, done: false },
            { label: "Drop text into a clean 3-slide template", minutes: 8, done: false },
            { label: "Review caption, verify CTA, and publish", minutes: 3, done: false },
          ]
        : [
            { label: "Finalize cover headline and 5 slide bullets", minutes: 5, done: false },
            { label: "Build all 5 slides using one clean reusable layout", minutes: 15, done: false },
            { label: "Verify slide 5 recap card and caption CTA match your goal", minutes: 5, done: false },
            { label: "Preview mobile legibility and schedule/publish", minutes: 5, done: false },
          ];

    return {
      title,
      angleLabel: `${slideCount}-slide actionable checklist`,
      openingHook,
      closingCta,
      outlineSteps,
      productionSteps,
    };
  }

  if (format === "Reel") {
    if (language === "tr") {
      const title =
        goal === "comments"
          ? `${topic}: 25 saniyelik soru-cevap & odak kontrolü`
          : goal === "shares"
            ? `${topic}: Aynı dertten muzdarip olanlara 20 saniyelik mini ipucu`
            : `${topic}: Tek çekimde uygulanabilir 3 adımlı rutin`;

      const openingHook =
        goal === "comments"
          ? `${topic} yaparken bugün tek bir şeye odaklanacak olsan hangisini seçerdin? Benimki şu:`
          : goal === "shares"
            ? `${topic} konusunda her seferinde aynı yerde takılan birine gönderilecek 20 saniyelik özet.`
            : `İlk 3 saniyede sonucu gör: ${topic} için her gün kullandığım 3 kısa adım.`;

      const closingCta =
        goal === "comments"
          ? "Bugün bitirmek istediğin tek görevi yoruma yaz, akşam kontrol edelim."
          : goal === "shares"
            ? "Buna bugün ihtiyacı olan tek bir arkadaşına gönder."
            : "Bir sonraki uygulamada hatırlamak için kaydet.";

      const outlineSteps: OutlineStep[] = [
        {
          stepNumber: 1,
          label: "0–3 sn — İlk kare kancası",
          purpose: "Ekranda büyük alt başlık + doğrudan sonuç veya soruyla kaydırmayı durdur.",
          minutes: 5,
        },
        {
          stepNumber: 2,
          label: "3–12 sn — Somut sahne / 1. adım",
          purpose: "Tek çekim masa/ekran görüntüsü üstünde en önemli adımı göster.",
          minutes: 7,
        },
        {
          stepNumber: 3,
          label: "12–22 sn — Kısa kanıt & 2. adım",
          purpose: "Karmaşayı azaltan pratik detayı kısa cümleyle tamamla.",
          minutes: 7,
        },
        {
          stepNumber: 4,
          label: "22–28 sn — Net bitiş & CTA",
          purpose: "Ekranda tek bir çağrı sorusu bırakarak hedef etkileşimi tetikle.",
          minutes: 6,
        },
      ];

      const productionSteps: ProductionStep[] = [
        { label: "25 saniyelik 4 cümlelik konuşma/metin akışını yaz", minutes: 5, done: false },
        { label: "Tek açıda 2 kısa deneme çekimi al (ekstra kurguya girme)", minutes: 10, done: false },
        { label: "İlk 3 saniye kanca yazısını ve otomatik altyazıyı ekle", minutes: 10, done: false },
        { label: "Açıklamayı yapıştır, kapağı seç ve paylaş", minutes: 5, done: false },
      ];

      return {
        title,
        angleLabel: "Tek çekim kısa Reel",
        openingHook,
        closingCta,
        outlineSteps,
        productionSteps,
      };
    }

    const title =
      goal === "comments"
        ? `${topic}: 25-second accountability prompt Reel`
        : goal === "shares"
          ? `${topic}: 20-second relatable tip built for sharing`
          : `${topic}: single-take 3-step routine Reel`;

    const openingHook =
      goal === "comments"
        ? `If you could finish only ONE ${topic} task today, what would it be? Here is mine:`
        : goal === "shares"
          ? `Here is the 20-second ${topic} fix I wish someone had sent me last month.`
          : `Watch the result first — here is the exact 3-step ${topic} setup in under 25 seconds.`;

    const closingCta =
      goal === "comments"
        ? "Drop the one task you're finishing today in the comments."
        : goal === "shares"
          ? "Send this to one friend who needs this reminder today."
          : "Save this Reel to revisit before your next session.";

    const outlineSteps: OutlineStep[] = [
      {
        stepNumber: 1,
        label: "0–3s — First-frame hook",
        purpose: "Bold on-screen text with a clear question or visible result to stop the scroll.",
        minutes: 5,
      },
      {
        stepNumber: 2,
        label: "3–12s — Single-take demonstration",
        purpose: "Show step 1 in real time without complex transitions.",
        minutes: 7,
      },
      {
        stepNumber: 3,
        label: "12–22s — Practical payoff",
        purpose: "Deliver the concrete adjustment that makes the biggest difference.",
        minutes: 7,
      },
      {
        stepNumber: 4,
        label: "22–28s — Direct goal CTA",
        purpose: "End with one clear visual + spoken prompt tied to your target metric.",
        minutes: 6,
      },
    ];

    const productionSteps: ProductionStep[] = [
      { label: "Write 4 short spoken/on-screen lines (under 65 words)", minutes: 5, done: false },
      { label: "Film one clean static-angle clip in 1–2 takes", minutes: 10, done: false },
      { label: "Add opening 3s hook text and captions", minutes: 10, done: false },
      { label: "Paste caption, verify cover text, and publish", minutes: 5, done: false },
    ];

    return {
      title,
      angleLabel: "Single-take short Reel",
      openingHook,
      closingCta,
      outlineSteps,
      productionSteps,
    };
  }

  // Image format (low-effort visual note / one-page card)
  if (language === "tr") {
    return {
      title: `${topic}: Tek ekranlık hızlı özet kartı`,
      angleLabel: "Düşük eforlu tek görsel özet",
      openingHook: `${topic} için uzun rehberlere gerek yok — tek bakışta kontrol edebileceğin sade özet kartı.`,
      closingCta:
        goal === "saves"
          ? "İhtiyacın olduğunda 5 saniyede bakmak için kaydet."
          : goal === "comments"
            ? "Bu listeye sen hangi 1 maddeyi eklerdin? Yoruma yaz."
            : "Aynı konuyla uğraşan bir arkadaşına gönder.",
      outlineSteps: [
        { stepNumber: 1, label: "Üst başlık", purpose: `${topic} vaadini 6 kelimeyi aşmadan yaz.`, minutes: 4 },
        { stepNumber: 2, label: "3–4 kısa madde", purpose: "Okunabilir tek görsel kartta ana kontrol noktalarını listele.", minutes: 8 },
        { stepNumber: 3, label: "Alt not + CTA", purpose: "Açıklamada tek bir somut etkileşim çağrısı ver.", minutes: 4 },
      ],
      productionSteps: [
        { label: "Kart başlığını ve 4 maddeyi netleştir", minutes: 5, done: false },
        { label: "Tek görsel not kartını hazırla", minutes: 8, done: false },
        { label: "Açıklamayı ekleyip paylaş", minutes: 4, done: false },
      ],
    };
  }

  return {
    title: `${topic}: one-screen reference card`,
    angleLabel: "Low-effort single visual card",
    openingHook: `No 10-minute guide needed — here is the one-screen ${topic} card I keep coming back to.`,
    closingCta:
      goal === "saves"
        ? "Save this single card for quick reference later."
        : goal === "comments"
          ? "What is the one item you would add to this card? Comment below."
          : "Share this quick card with a friend tackling the same goal.",
    outlineSteps: [
      { stepNumber: 1, label: "Headline", purpose: `Summarize the ${topic} takeaway in under 7 words.`, minutes: 4 },
      { stepNumber: 2, label: "3–4 scannable bullets", purpose: "Place crisp, high-contrast points on one clean card.", minutes: 8 },
      { stepNumber: 3, label: "Caption + CTA", purpose: "Add brief personal context and one clear goal CTA.", minutes: 4 },
    ],
    productionSteps: [
      { label: "Draft the headline and 4 concise points", minutes: 5, done: false },
      { label: "Design one clean square/4:5 note card", minutes: 8, done: false },
      { label: "Attach caption and publish", minutes: 4, done: false },
    ],
  };
}

function buildWhySummary(params: {
  format: PostFormat;
  topic: string;
  goal: GoalType;
  language: OutputLanguage;
  evidence: ComparisonEvidence;
  selectedStats: FormatGroupStats | null;
  comparatorStats: FormatGroupStats | null;
  isPrimary: boolean;
  isExploratoryOnly: boolean;
}): string {
  const {
    format,
    topic,
    goal,
    language,
    evidence,
    selectedStats,
    comparatorStats,
    isPrimary,
    isExploratoryOnly,
  } = params;

  const goalEn = goal === "saves" ? "save rate" : goal === "comments" ? "comment rate" : "share rate";
  const goalTr = goal === "saves" ? "kaydetme oranı" : goal === "comments" ? "yorum oranı" : "paylaşım oranı";

  if (selectedStats && comparatorStats && isPrimary && !isExploratoryOnly) {
    const delta = selectedStats.medianRatePct - comparatorStats.medianRatePct;
    if (language === "tr") {
      return `Hesabındaki karşılaştırılabilir "${topic}" gönderilerinde ${format} medyan ${goalTr} ${formatPct(selectedStats.medianRatePct)} (n=${selectedStats.validCount}), ${comparatorStats.format} medyanı ${formatPct(comparatorStats.medianRatePct)} (n=${comparatorStats.validCount}) — fark ${formatPpDelta(delta, 1, "tr")}. Bu keşif eşiği (grup başı ≥ ${MIN_EXPLORATORY_SAMPLE_SIZE}) karşılandığı için ${format} öne çıktı.`;
    }
    return `In comparable "${topic}" posts on your account, ${format} achieved a median ${goalEn} of ${formatPct(selectedStats.medianRatePct)} (n=${selectedStats.validCount}) vs ${formatPct(comparatorStats.medianRatePct)} for ${comparatorStats.format} (n=${comparatorStats.validCount}), a difference of ${formatPpDelta(delta, 1, "en")}.`;
  }

  if (selectedStats && comparatorStats && !isPrimary) {
    const delta = selectedStats.medianRatePct - comparatorStats.medianRatePct;
    if (language === "tr") {
      return `Alternatif seçenek: ${format} medyan ${goalTr} ${formatPct(selectedStats.medianRatePct)} (n=${selectedStats.validCount}); lider ${comparatorStats.format} formatına göre ${formatPpDelta(delta, 1, "tr")} farkta. Farklı bir formatı denemek veya çeşitlilik test etmek için kullanılabilir.`;
    }
    return `Alternative option: ${format} has a median ${goalEn} of ${formatPct(selectedStats.medianRatePct)} (n=${selectedStats.validCount}) compared with ${formatPct(comparatorStats.medianRatePct)} for ${comparatorStats.format} (${formatPpDelta(delta, 1, "en")}). Useful when you want to test an alternative angle.`;
  }

  if (selectedStats) {
    if (language === "tr") {
      return `Keşif amaçlı öneri: "${topic}" için ${format} grubunda ${selectedStats.validCount} geçerli gönderi var (medyan ${goalTr}: ${formatPct(selectedStats.medianRatePct)}). Karşılaştırma için yeterli örneklem (grup başı en az ${MIN_EXPLORATORY_SAMPLE_SIZE}) henüz oluşmadı; bunu bir test fikri olarak değerlendirin.`;
    }
    return `Exploratory idea: ${format} has ${selectedStats.validCount} valid post(s) for "${topic}" (median ${goalEn}: ${formatPct(selectedStats.medianRatePct)}), which is below the multi-group exploratory threshold (n ≥ ${MIN_EXPLORATORY_SAMPLE_SIZE} per format). Treat this as an experiment to gather comparable data.`;
  }

  if (language === "tr") {
    return `Bu format için hesabında henüz geçerli ${goalTr} verisi bulunmuyor (toplam geçerli gönderi: ${evidence.validPostsConsidered}). Eksik kıyaslama verisini oluşturmak için kontrollü bir keşif deneyi olarak önerildi.`;
  }
  return `No valid ${goalEn} history exists yet for ${format} in this slice (${evidence.validPostsConsidered} valid posts total). Offered as a structured exploratory test to collect comparable baseline data.`;
}

function buildEffortFitNote(
  format: PostFormat,
  budget: TimeBudgetMinutes,
  energy: EnergyLevel | null,
  estimatedMinutes: number,
  language: OutputLanguage,
): string {
  if (language === "tr") {
    const energyPart =
      energy === "low"
        ? " Düşük enerji seçimin için sade ve tek oturuşta bitecek adımlara indirildi."
        : energy === "high"
          ? " Yüksek enerji seçimin için açılış ve görsel kaliteye ek özen payı bırakıldı."
          : "";
    return `Tahmini süre ~${estimatedMinutes} dk (${budget} dk bütçene uygun ${format} planı).${energyPart}`;
  }
  const energyPart =
    energy === "low"
      ? " Scoped down to low-friction steps to fit your optional low-energy check-in."
      : energy === "high"
        ? " Leaves room for a sharper opening hook and tighter visual polish."
        : "";
  return `Estimated effort ~${estimatedMinutes} min (fits your ${budget}-min budget for ${format}).${energyPart}`;
}

/**
 * Deterministic recommendation engine combining goal-aligned median evidence,
 * time budget, optional energy input, circular posting-time analysis, and distinct rejectable alternatives.
 * No fabricated confidence scores or predicted ER multipliers.
 */
export function generateRecommendationPlan(
  allPosts: PostRecord[],
  request: RecommendationRequest,
): RecommendationPlanResult {
  const {
    accountId,
    accountTimezone,
    goal,
    timeBudgetMinutes,
    energyLevel,
    topicFocus,
    outputLanguage,
    rejectedIds = [],
    rejectionReasons = [],
  } = request;

  const accountPosts = filterPostsByAccount(allPosts, accountId);
  const evidence = evaluateFormatComparison(accountPosts, {
    accountId,
    goal,
    topicFocus,
  });

  const legacyBaseline = buildLegacyTopFiveBaseline(accountPosts, accountId);

  const availableTopics = Array.from(
    new Set(accountPosts.map((p) => p.topic.trim()).filter(Boolean)),
  );
  const primaryTopic =
    evidence.selectedTopic ??
    topicFocus ??
    availableTopics[0] ??
    (outputLanguage === "tr" ? "Ders Çalışma" : "Study Productivity");

  const secondaryTopic =
    availableTopics.find((t) => t.toLowerCase() !== primaryTopic.toLowerCase()) ?? primaryTopic;

  // Build ordered format candidates grounded in evidence, then adjusted for explicit user rejection reasons
  const allFormats: PostFormat[] = ["Carousel", "Reel", "Image"];
  const evidenceFormats = evidence.formatGroups.map((g) => g.format);
  const missingFormats = allFormats.filter((f) => !evidenceFormats.includes(f));

  // If no data exists at all, pick sensible goal+budget defaults as exploratory ideas
  let orderedFormats: PostFormat[];
  if (evidenceFormats.length > 0) {
    orderedFormats = [...evidenceFormats, ...missingFormats];
  } else if (goal === "saves") {
    orderedFormats = timeBudgetMinutes === 15 ? ["Image", "Carousel", "Reel"] : ["Carousel", "Image", "Reel"];
  } else if (goal === "comments") {
    orderedFormats = ["Reel", "Carousel", "Image"];
  } else {
    orderedFormats = ["Carousel", "Reel", "Image"];
  }

  // Respect explicit user rejection reason "no_filming_today" by moving Reel down
  if (rejectionReasons.includes("no_filming_today")) {
    orderedFormats = [
      ...orderedFormats.filter((f) => f !== "Reel"),
      ...orderedFormats.filter((f) => f === "Reel"),
    ];
  }

  // Respect low energy + 15 min constraint by preferring low-friction Image/Carousel unless evidence clearly overrides
  if (energyLevel === "low" && timeBudgetMinutes === 15 && !evidence.hasExploratorySupport) {
    orderedFormats = ["Image", "Carousel", "Reel"];
  }

  // Construct 3–4 genuinely distinct candidate options
  const candidateSpecs: Array<{
    id: string;
    format: PostFormat;
    topic: string;
    variantIndex: number;
  }> = [
    {
      id: `${orderedFormats[0]}::${primaryTopic}::0`,
      format: orderedFormats[0],
      topic: primaryTopic,
      variantIndex: 0,
    },
    {
      id: `${orderedFormats[1]}::${primaryTopic}::0`,
      format: orderedFormats[1],
      topic: primaryTopic,
      variantIndex: 0,
    },
    {
      id: `${orderedFormats[0]}::${secondaryTopic}::1`,
      format: orderedFormats[0],
      topic: secondaryTopic,
      variantIndex: 1,
    },
    {
      id: `${orderedFormats[2]}::${primaryTopic}::0`,
      format: orderedFormats[2],
      topic: primaryTopic,
      variantIndex: 0,
    },
  ];

  // Deduplicate candidate specs by id
  const uniqueSpecs = candidateSpecs.filter(
    (spec, idx, arr) => arr.findIndex((s) => s.id === spec.id) === idx,
  );

  const candidates: ContentRecommendation[] = uniqueSpecs.map((spec, idx) => {
    const selectedFormatStats =
      evidence.formatGroups.find((g) => g.format === spec.format) ?? null;
    const comparatorFormatStats =
      evidence.formatGroups.find((g) => g.format !== spec.format) ?? null;

    const isPrimaryDataLeader =
      evidence.leader !== null &&
      evidence.leader.format === spec.format &&
      spec.topic === primaryTopic &&
      spec.variantIndex === 0;

    const isExploratoryOnly =
      !evidence.hasExploratorySupport ||
      !selectedFormatStats ||
      !selectedFormatStats.meetsExploratoryThreshold;

    const estimatedMinutes = estimateMinutesForPlan(spec.format, timeBudgetMinutes, energyLevel);

    const content = buildDynamicTitleAndHook({
      format: spec.format,
      topic: spec.topic,
      goal,
      timeBudgetMinutes,
      language: outputLanguage,
      variantIndex: spec.variantIndex,
    });

    const formatPostsForTime =
      selectedFormatStats && selectedFormatStats.sourcePosts.length >= 5
        ? selectedFormatStats.sourcePosts.map((s) => s.post)
        : accountPosts;
    const postingTime = analyzePostingTimeWindow(formatPostsForTime, accountTimezone, 5);

    const windowText = evidence.windowHoursUsed ? `${evidence.windowHoursUsed}h` : "48h";
    const baselineText = selectedFormatStats
      ? formatPct(selectedFormatStats.medianRatePct)
      : "new baseline";

    const hypothesis =
      outputLanguage === "tr"
        ? `"${spec.topic}" konusunda ${spec.format} formatı (${content.angleLabel}), ${windowText} sonunda hedef ${goal === "saves" ? "kaydetme" : goal === "comments" ? "yorum" : "paylaşım"} oranında mevcut ${baselineText} referansını yakalayabilir veya geçebilir.`
        : `Publishing a ${spec.format} (${content.angleLabel}) on "${spec.topic}" will match or outperform the ${baselineText} ${goal} rate reference measured at ${windowText}.`;

    return {
      id: spec.id,
      optionIndex: idx,
      isPrimaryDataLeader,
      isExploratoryOnly,
      format: spec.format,
      topic: spec.topic,
      goal,
      language: outputLanguage,
      title: content.title,
      angleLabel: content.angleLabel,
      openingHook: content.openingHook,
      closingCta: content.closingCta,
      estimatedMinutes,
      outlineSteps: content.outlineSteps,
      productionSteps: content.productionSteps,
      whySummary: buildWhySummary({
        format: spec.format,
        topic: spec.topic,
        goal,
        language: outputLanguage,
        evidence,
        selectedStats: selectedFormatStats,
        comparatorStats: comparatorFormatStats,
        isPrimary: isPrimaryDataLeader,
        isExploratoryOnly,
      }),
      effortFitNote: buildEffortFitNote(
        spec.format,
        timeBudgetMinutes,
        energyLevel,
        estimatedMinutes,
        outputLanguage,
      ),
      hypothesis,
      evidence,
      postingTime,
      legacyBaseline,
      selectedFormatStats,
      comparatorFormatStats,
    };
  });

  const rejectedSet = new Set(rejectedIds);
  const nonRejected = candidates.filter((c) => !rejectedSet.has(c.id));
  const active = nonRejected[0] ?? candidates[0];
  const alternatives = candidates.filter((c) => c.id !== active.id);

  return {
    active,
    alternatives,
    allCandidatesCount: candidates.length,
  };
}
