import type { UserAsset } from '../types/asset'
import type { AssetId, HistoricalPoint, HistoricalRateSeries, MarketRate } from '../types/market'

export type RecommendationRisk = 'low' | 'medium' | 'high' | 'unknown'
export type RecommendationPriority = 'high' | 'medium' | 'low'

export interface AssetRecommendation {
  assetId: AssetId
  name: string
  symbol: string
  currentPrice: number
  displayUnit: string
  trendUnit: string
  trendBasisLabel: string
  change24h: number | null
  change7d: number | null
  change30d: number | null
  dailyVolatility30d: number | null
  portfolioShare: number | null
  holdingValueToman: number
  score: number | null
  priority: RecommendationPriority | null
  risk: RecommendationRisk
  historyCount: number
  confidence: 'high' | 'medium' | 'low'
  reasons: string[]
  cautions: string[]
  stale: boolean
  updatedAt: string | null
}

const DAY_MS = 24 * 60 * 60 * 1000

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function percentChange(current: number, previous: number | null): number | null {
  if (previous === null || previous <= 0 || !Number.isFinite(current)) return null
  return ((current / previous) - 1) * 100
}

function dateAtUtc(date: string): number {
  return new Date(`${date}T00:00:00.000Z`).getTime()
}

function findBaseline(points: HistoricalPoint[], targetTime: number): number | null {
  let baseline: HistoricalPoint | null = null
  for (const point of points) {
    if (dateAtUtc(point.date) <= targetTime) baseline = point
    else break
  }
  if (!baseline || targetTime - dateAtUtc(baseline.date) > 3 * DAY_MS) return null
  return baseline.price
}

function getDailyVolatility(points: HistoricalPoint[]): number | null {
  if (points.length < 6) return null
  const latestTime = dateAtUtc(points[points.length - 1].date)
  if (Date.now() - latestTime > 3 * DAY_MS) return null
  const recent = points.filter((point) => dateAtUtc(point.date) >= latestTime - 30 * DAY_MS)
  const returns: number[] = []
  for (let index = 1; index < recent.length; index += 1) {
    const previous = recent[index - 1].price
    const current = recent[index].price
    if (previous > 0) returns.push(((current / previous) - 1) * 100)
  }
  if (returns.length < 5) return null
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length
  const variance = returns.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / returns.length
  return Math.sqrt(variance)
}

function priorityFor(score: number): RecommendationPriority {
  if (score >= 70) return 'high'
  if (score >= 50) return 'medium'
  return 'low'
}

function riskFor(input: {
  stale: boolean
  volatility: number | null
  change24h: number | null
  spread: number | null
  sources: number | null
}): RecommendationRisk {
  if (input.stale) return 'high'
  if ((input.volatility ?? 0) >= 3.5 || Math.abs(input.change24h ?? 0) >= 5 || (input.spread ?? 0) >= 2 || input.sources === 1) return 'high'
  if ((input.volatility ?? 0) >= 1.5 || Math.abs(input.change24h ?? 0) >= 2.5 || (input.spread ?? 0) >= 1) return 'medium'
  if (input.volatility === null) return 'unknown'
  return 'low'
}

function getConfidence(points: HistoricalPoint[], change7d: number | null, change30d: number | null): AssetRecommendation['confidence'] {
  if (points.length >= 30 && change7d !== null && change30d !== null) return 'high'
  if (points.length >= 8 && change7d !== null) return 'medium'
  return 'low'
}

function makeReasons(input: {
  change7d: number | null
  change30d: number | null
  portfolioShare: number | null
  historyCount: number
  trendBasisLabel: string
}): string[] {
  const reasons: string[] = []
  if (input.change7d !== null) {
    if (input.change7d > 1) reasons.push(`روند ۷ روزه مثبت بوده است (${input.change7d.toFixed(1)}٪).`)
    else if (input.change7d < -1) reasons.push(`قیمت در ۷ روز اخیر ${Math.abs(input.change7d).toFixed(1)}٪ کاهش داشته است.`)
    else reasons.push('تغییر قیمت در بازه ۷ روزه محدود بوده است.')
  }
  if (input.change30d !== null) {
    if (input.change30d > 2) reasons.push(`بازده ۳۰ روزه مثبت است (${input.change30d.toFixed(1)}٪).`)
    else if (input.change30d < -2) reasons.push(`بازده ۳۰ روزه منفی است (${input.change30d.toFixed(1)}٪).`)
    else reasons.push('تغییر قیمت در بازه ۳۰ روزه نزدیک به ثبات بوده است.')
  }
  if (input.portfolioShare === null) reasons.push('برای ارزیابی ترکیب سبد، هنوز ارزش کل دارایی‌ها ثبت نشده است.')
  else if (input.portfolioShare === 0) reasons.push('این دارایی در سبد فعلی ثبت نشده و می‌تواند از نظر تنوع سبد بررسی شود.')
  else if (input.portfolioShare >= 30) reasons.push(`سهم این دارایی از کل سبد ${input.portfolioShare.toFixed(1)}٪ است؛ تمرکز سبد قابل توجه است.`)
  else reasons.push(`سهم فعلی این دارایی از کل سبد ${input.portfolioShare.toFixed(1)}٪ است.`)
  if (input.historyCount < 30) reasons.push('تعداد داده‌های تاریخی برای ارزیابی بلندتر محدود است.')
  if (input.trendBasisLabel) reasons.push(input.trendBasisLabel)
  return reasons
}

function makeCautions(input: {
  stale: boolean
  volatility: number | null
  change24h: number | null
  spread: number | null
  sources: number | null
  change7d: number | null
  change30d: number | null
  score: number | null
}): string[] {
  const cautions: string[] = []
  if (input.stale) cautions.push('نرخ فعلی قدیمی علامت‌گذاری شده است؛ تا دریافت داده تازه امتیاز صادر نمی‌شود.')
  if (input.volatility !== null && input.volatility >= 1.5) cautions.push(`نوسان روزانه در بازه اخیر حدود ${input.volatility.toFixed(2)}٪ بوده است.`)
  if (input.change24h !== null && Math.abs(input.change24h) >= 2.5) cautions.push(`تغییر ۲۴ ساعته قابل توجه است (${input.change24h.toFixed(2)}٪).`)
  if (input.spread !== null && input.spread >= 1) cautions.push(`اختلاف قیمت منابع حدود ${input.spread.toFixed(2)}٪ گزارش شده است.`)
  if (input.sources === 1) cautions.push('قیمت فعلی فقط از یک منبع دریافت شده و تأیید چندمنبعی ندارد.')
  if (input.change7d !== null && input.change30d !== null && Math.sign(input.change7d) !== Math.sign(input.change30d) && Math.abs(input.change7d) > 1 && Math.abs(input.change30d) > 1) {
    cautions.push('جهت تغییر قیمت در بازه ۷ و ۳۰ روزه یکسان نیست؛ روند کوتاه‌مدت و میان‌مدت واگراست.')
  }
  if (input.score === null) cautions.push('داده کافی یا تازه برای محاسبه امتیاز بررسی وجود ندارد.')
  cautions.push('امتیاز، احتمال سود یا تضمین بازده آینده نیست.')
  return cautions
}

export function buildAssetRecommendations(
  assets: UserAsset[],
  rates: MarketRate[],
  historical: HistoricalRateSeries,
): AssetRecommendation[] {
  const portfolioValue = assets.reduce((sum, asset) => {
    if (asset.category === 'market' && asset.marketAssetId) {
      const matchingRate = rates.find((rate) => rate.id === asset.marketAssetId)
      if (matchingRate?.displayUnit === 'تومان' && matchingRate.price > 0) return sum + (asset.amount * matchingRate.price)
    }
    return sum + Math.max(0, asset.totalValueToman || 0)
  }, 0)

  return rates.map((rate) => {
    const points = (historical[rate.id] ?? []).filter((point) => point.price > 0).sort((a, b) => a.date.localeCompare(b.date))
    const now = Date.now()
    const change7d = points.length > 0
      ? percentChange(rate.trendPrice, findBaseline(points, now - 7 * DAY_MS))
      : null
    const change30d = points.length > 0
      ? percentChange(rate.trendPrice, findBaseline(points, now - 30 * DAY_MS))
      : null
    const volatility = getDailyVolatility(points)
    const holdingValueToman = assets
      .filter((asset) => asset.marketAssetId === rate.id)
      .reduce((sum, asset) => {
        if (rate.displayUnit === 'تومان' && rate.price > 0) return sum + (asset.amount * rate.price)
        return sum + Math.max(0, asset.totalValueToman || 0)
      }, 0)
    const portfolioShare = portfolioValue > 0 ? (holdingValueToman / portfolioValue) * 100 : null
    const risk = riskFor({ stale: rate.stale, volatility, change24h: rate.changePercent, spread: rate.spreadPercent, sources: rate.sourcesCount })

    const weightedMomentum = change7d !== null && change30d !== null
      ? change7d * 0.55 + change30d * 0.45
      : change7d ?? change30d
    const trendPoints = weightedMomentum === null ? 0 : clamp(weightedMomentum * 1.25, -20, 20)
    const riskPenalty = (volatility ?? 0) >= 3.5 ? 18
      : (volatility ?? 0) >= 2.5 ? 13
        : (volatility ?? 0) >= 1.5 ? 8
          : (volatility ?? 0) >= 0.9 ? 4 : 0
    const dailyMovePenalty = Math.abs(rate.changePercent ?? 0) >= 5 ? 10
      : Math.abs(rate.changePercent ?? 0) >= 3 ? 6
        : Math.abs(rate.changePercent ?? 0) >= 2 ? 3 : 0
    const spreadPenalty = (rate.spreadPercent ?? 0) >= 2 ? 5 : (rate.spreadPercent ?? 0) >= 1 ? 2 : 0
    const sourcePenalty = rate.sourcesCount === 1 ? 2 : 0
    const diversificationAdjustment = portfolioShare === null ? 0
      : portfolioShare === 0 ? 6
        : portfolioShare >= 30 ? -12
          : portfolioShare >= 20 ? -7
            : portfolioShare >= 10 ? -3
              : 2

    const hasTrendData = weightedMomentum !== null
    const score = rate.stale || !hasTrendData
      ? null
      : Math.round(clamp(50 + trendPoints + diversificationAdjustment - riskPenalty - dailyMovePenalty - spreadPenalty - sourcePenalty, 0, 100))
    const cautions = makeCautions({ stale: rate.stale, volatility, change24h: rate.changePercent, spread: rate.spreadPercent, sources: rate.sourcesCount, change7d, change30d, score })
    if (rate.id === 'btc') cautions.unshift('روند بیت‌کوین بر اساس قیمت جهانی دلار است؛ تغییر نرخ دلار/تتر و فاصله قیمت بازار ایران از بازار جهانی در این روند لحاظ نشده است.')

    return {
      assetId: rate.id,
      name: rate.name,
      symbol: rate.symbol,
      currentPrice: rate.price,
      displayUnit: rate.displayUnit,
      trendUnit: rate.trendUnit,
      trendBasisLabel: rate.id === 'btc' ? 'روند ۷ و ۳۰ روزه بر اساس قیمت جهانی بیت‌کوین به دلار محاسبه شده است.' : `روند قیمت بر اساس ${rate.trendUnit} محاسبه شده است.`,
      change24h: rate.changePercent,
      change7d,
      change30d,
      dailyVolatility30d: volatility,
      portfolioShare,
      holdingValueToman,
      score,
      priority: score === null ? null : priorityFor(score),
      risk,
      historyCount: points.length,
      confidence: getConfidence(points, change7d, change30d),
      reasons: makeReasons({ change7d, change30d, portfolioShare, historyCount: points.length, trendBasisLabel: rate.id === 'btc' ? 'روند ۷ و ۳۰ روزه بر اساس قیمت جهانی بیت‌کوین به دلار محاسبه شده است.' : `روند قیمت بر اساس ${rate.trendUnit} محاسبه شده است.` }),
      cautions,
      stale: rate.stale,
      updatedAt: rate.updatedAt,
    }
  }).sort((a, b) => {
    if (a.score === null && b.score === null) return a.name.localeCompare(b.name, 'fa')
    if (a.score === null) return 1
    if (b.score === null) return -1
    return b.score - a.score
  })
}
