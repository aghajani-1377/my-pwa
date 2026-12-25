import type { UserAsset, UserAssetInput } from '../types/asset'
import type { AssetTransaction, AssetTransactionInput } from '../types/transaction'
import type { AssetActivity, AssetSnapshot } from '../types/activity'
import type { CashFlowTransaction, CashFlowTransactionInput } from '../types/cashFlow'
import { calculateCostBasisAfterTransaction } from '../utils/performance'

const DB_NAME = 'raha-finance-db'
const DB_VERSION = 4
const STORE_NAME = 'assets'
const TRANSACTION_STORE_NAME = 'transactions'
const ACTIVITY_STORE_NAME = 'assetActivities'
const CASH_FLOW_STORE_NAME = 'cashFlowTransactions'

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('مرورگر شما از ذخیره‌سازی محلی پشتیبانی نمی‌کند.'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt')
      }
      if (!database.objectStoreNames.contains(TRANSACTION_STORE_NAME)) {
        const transactionStore = database.createObjectStore(TRANSACTION_STORE_NAME, { keyPath: 'id' })
        transactionStore.createIndex('assetId', 'assetId')
        transactionStore.createIndex('transactionDate', 'transactionDate')
        transactionStore.createIndex('createdAt', 'createdAt')
      }
      if (!database.objectStoreNames.contains(ACTIVITY_STORE_NAME)) {
        const activityStore = database.createObjectStore(ACTIVITY_STORE_NAME, { keyPath: 'id' })
        activityStore.createIndex('assetId', 'assetId')
        activityStore.createIndex('createdAt', 'createdAt')
      }
      if (!database.objectStoreNames.contains(CASH_FLOW_STORE_NAME)) {
        const cashFlowStore = database.createObjectStore(CASH_FLOW_STORE_NAME, { keyPath: 'id' })
        cashFlowStore.createIndex('date', 'date')
        cashFlowStore.createIndex('type', 'type')
        cashFlowStore.createIndex('category', 'category')
        cashFlowStore.createIndex('createdAt', 'createdAt')
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('بازکردن پایگاه داده ناموفق بود.'))
    request.onblocked = () => reject(new Error('به‌روزرسانی پایگاه داده مسدود شده است. همه زبانه‌های دیگر اپ را ببند و دوباره تلاش کن.'))
  })
}

function createAssetSnapshot(asset: UserAsset): AssetSnapshot {
  return {
    name: asset.name,
    amount: asset.amount,
    unit: asset.unit,
    totalValueToman: asset.totalValueToman,
    costBasisToman: asset.costBasisToman ?? asset.totalValueToman,
    purchaseDate: asset.purchaseDate,
  }
}

export async function getAssets(): Promise<UserAsset[]> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    // IndexedDB records from older app versions are upgraded lazily without discarding user data.
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const request = store.getAll()
    let assets: UserAsset[] = []
    request.onsuccess = () => {
      assets = (request.result as UserAsset[]).map((asset) => {
        const hasCostBasis = typeof asset.costBasisToman === 'number' && Number.isFinite(asset.costBasisToman)
        const costBasisToman = hasCostBasis ? Math.max(0, asset.costBasisToman as number) : Math.max(0, asset.totalValueToman || 0)
        const hasOpeningSnapshot = typeof asset.openingAmount === 'number'
          && typeof asset.openingCostBasisToman === 'number'
          && Object.prototype.hasOwnProperty.call(asset, 'openingPurchaseDate')
        if (hasCostBasis && (hasOpeningSnapshot || asset.hasTrackedTransactions)) return asset

        const migrated: UserAsset = {
          ...asset,
          costBasisToman,
          costBasisEstimated: hasCostBasis ? (asset.costBasisEstimated ?? true) : true,
          hasTrackedTransactions: asset.hasTrackedTransactions ?? false,
          ...(!hasOpeningSnapshot && !(asset.hasTrackedTransactions ?? false) ? {
            openingAmount: asset.amount,
            openingCostBasisToman: costBasisToman,
            openingPurchaseDate: asset.purchaseDate,
            openingCostBasisEstimated: asset.costBasisEstimated ?? !hasCostBasis,
          } : {}),
        }
        store.put(migrated)
        return migrated
      })
    }
    request.onerror = () => reject(request.error ?? new Error('خواندن دارایی‌ها ناموفق بود.'))
    transaction.oncomplete = () => {
      database.close()
      resolve(assets.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('خواندن دارایی‌ها ناموفق بود.'))
    }
    transaction.onabort = () => database.close()
  })
}

export async function getTransactions(): Promise<AssetTransaction[]> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(TRANSACTION_STORE_NAME, 'readonly')
    const request = transaction.objectStore(TRANSACTION_STORE_NAME).getAll()
    request.onsuccess = () => {
      const items = request.result as AssetTransaction[]
      resolve(items.sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.createdAt.localeCompare(a.createdAt)))
    }
    request.onerror = () => reject(request.error ?? new Error('خواندن سوابق معاملات ناموفق بود.'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

export async function getAssetActivities(): Promise<AssetActivity[]> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(ACTIVITY_STORE_NAME, 'readonly')
    const request = transaction.objectStore(ACTIVITY_STORE_NAME).getAll()
    request.onsuccess = () => {
      const items = request.result as AssetActivity[]
      resolve(items.sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    }
    request.onerror = () => reject(request.error ?? new Error('خواندن تاریخچه تغییرات ناموفق بود.'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

export async function addAsset(input: UserAssetInput): Promise<UserAsset> {
  const database = await openDatabase()
  const now = new Date().toISOString()
  const asset: UserAsset = {
    ...input,
    costBasisToman: Math.max(0, input.costBasisToman ?? input.totalValueToman),
    costBasisEstimated: input.costBasisEstimated ?? (input.category !== 'cash' && typeof input.costBasisToman !== 'number'),
    hasTrackedTransactions: false,
    openingAmount: input.amount,
    openingCostBasisToman: Math.max(0, input.costBasisToman ?? input.totalValueToman),
    openingPurchaseDate: input.purchaseDate,
    openingCostBasisEstimated: input.costBasisEstimated ?? (input.category !== 'cash' && typeof input.costBasisToman !== 'number'),
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
  }
  const activity: AssetActivity = {
    id: crypto.randomUUID(),
    assetId: asset.id,
    assetName: asset.name,
    type: 'created',
    before: null,
    after: createAssetSnapshot(asset),
    changedFields: [],
    createdAt: now,
  }
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME, ACTIVITY_STORE_NAME], 'readwrite')
    transaction.objectStore(STORE_NAME).add(asset)
    transaction.objectStore(ACTIVITY_STORE_NAME).add(activity)
    transaction.oncomplete = () => { database.close(); resolve(asset) }
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error('ذخیره دارایی ناموفق بود.')) }
  })
}

export async function deleteAsset(id: string): Promise<void> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME, ACTIVITY_STORE_NAME], 'readwrite')
    const assetStore = transaction.objectStore(STORE_NAME)
    const activityStore = transaction.objectStore(ACTIVITY_STORE_NAME)
    const request = assetStore.get(id)

    request.onsuccess = () => {
      const existing = request.result as UserAsset | undefined
      assetStore.delete(id)
      if (existing) {
        activityStore.add({
          id: crypto.randomUUID(),
          assetId: existing.id,
          assetName: existing.name,
          type: 'deleted',
          before: createAssetSnapshot(existing),
          after: null,
          changedFields: [],
          createdAt: new Date().toISOString(),
        } satisfies AssetActivity)
      }
    }

    request.onerror = () => reject(request.error ?? new Error('خواندن دارایی برای حذف ناموفق بود.'))
    transaction.oncomplete = () => { database.close(); resolve() }
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error('حذف دارایی ناموفق بود.')) }
  })
}

export async function updateAsset(id: string, input: UserAssetInput): Promise<UserAsset> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME, ACTIVITY_STORE_NAME], 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const activityStore = transaction.objectStore(ACTIVITY_STORE_NAME)
    const request = store.get(id)
    let updated: UserAsset | null = null

    request.onsuccess = () => {
      const existing = request.result as UserAsset | undefined
      if (!existing) {
        transaction.abort()
        reject(new Error('دارایی موردنظر پیدا نشد. صفحه را تازه‌سازی کن و دوباره تلاش کن.'))
        return
      }

      const categoryChanged = existing.category !== input.category || existing.marketAssetId !== input.marketAssetId
      const hasTrackedTransactions = existing.hasTrackedTransactions ?? false
      const existingCostBasis = typeof existing.costBasisToman === 'number'
        ? existing.costBasisToman
        : existing.totalValueToman
      let nextCostBasis = existingCostBasis
      const hasExplicitCostBasis = typeof input.costBasisToman === 'number' && Number.isFinite(input.costBasisToman)
      if (hasExplicitCostBasis) {
        nextCostBasis = Math.max(0, input.costBasisToman as number)
      } else if (categoryChanged || !hasTrackedTransactions) {
        // Before any tracked transactions, an edit becomes the new opening estimate.
        nextCostBasis = input.totalValueToman
      } else if (existing.amount > 0 && input.amount !== existing.amount) {
        // Quantity corrections preserve the average acquisition cost per unit.
        nextCostBasis = existingCostBasis * (input.amount / existing.amount)
      }

      const nextCostBasisEstimated = hasExplicitCostBasis
        ? (input.costBasisEstimated ?? false)
        : categoryChanged ? true : (existing.costBasisEstimated ?? true)
      updated = {
        ...existing,
        ...input,
        costBasisToman: Math.max(0, nextCostBasis),
        costBasisEstimated: nextCostBasisEstimated,
        hasTrackedTransactions: hasTrackedTransactions,
        ...(!hasTrackedTransactions ? {
          openingAmount: input.amount,
          openingCostBasisToman: Math.max(0, nextCostBasis),
          openingPurchaseDate: input.purchaseDate,
          openingCostBasisEstimated: nextCostBasisEstimated,
        } : {}),
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      }
      const changedFields = [
        ...(existing.name !== updated.name ? ['نام دارایی'] : []),
        ...(existing.category !== updated.category || existing.marketAssetId !== updated.marketAssetId ? ['نوع دارایی'] : []),
        ...(existing.amount !== updated.amount || existing.unit !== updated.unit ? ['مقدار'] : []),
        ...(existing.totalValueToman !== updated.totalValueToman ? ['ارزش کل'] : []),
        ...((existing.costBasisToman ?? existing.totalValueToman) !== (updated.costBasisToman ?? updated.totalValueToman) ? ['بهای تمام‌شده'] : []),
        ...(existing.purchaseDate !== updated.purchaseDate ? ['تاریخ خرید'] : []),
      ]
      store.put(updated)
      if (changedFields.length > 0) {
        activityStore.add({
          id: crypto.randomUUID(),
          assetId: existing.id,
          assetName: updated.name,
          type: 'updated',
          before: createAssetSnapshot(existing),
          after: createAssetSnapshot(updated),
          changedFields,
          createdAt: updated.updatedAt,
        } satisfies AssetActivity)
      }
    }

    request.onerror = () => reject(request.error ?? new Error('خواندن دارایی برای ویرایش ناموفق بود.'))
    transaction.oncomplete = () => {
      database.close()
      if (updated) resolve(updated)
      else reject(new Error('به‌روزرسانی دارایی انجام نشد.'))
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('به‌روزرسانی دارایی ناموفق بود.'))
    }
    transaction.onabort = () => { database.close() }
  })
}

/**
 * ثبت معامله و به‌روزرسانی موجودی دارایی در یک تراکنش IndexedDB انجام می‌شود.
 * برای دارایی‌های بازارمحور، ارزش نهایی با نرخ فعلی محاسبه می‌شود؛
 * برای دارایی‌های دستی، خرید به ارزش ثبت‌شده اضافه و فروش به نسبت مقدار کم می‌شود.
 */
export async function recordTransaction(
  input: AssetTransactionInput,
  currentMarketRateToman: number | null,
): Promise<AssetTransaction> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME, TRANSACTION_STORE_NAME], 'readwrite')
    const assetStore = transaction.objectStore(STORE_NAME)
    const transactionStore = transaction.objectStore(TRANSACTION_STORE_NAME)
    const request = assetStore.get(input.assetId)
    const now = new Date().toISOString()
    let savedTransaction: AssetTransaction | null = null
    let failure: Error | null = null

    request.onsuccess = () => {
      const asset = request.result as UserAsset | undefined
      if (!asset) {
        failure = new Error('دارایی انتخاب‌شده پیدا نشد. صفحه را تازه‌سازی کن و دوباره تلاش کن.')
        transaction.abort()
        return
      }

      if (!Number.isFinite(input.amount) || input.amount <= 0 || !Number.isFinite(input.totalValueToman) || input.totalValueToman <= 0) {
        failure = new Error('مقدار و مبلغ معامله باید بیشتر از صفر باشند.')
        transaction.abort()
        return
      }

      if (input.type === 'sell' && input.amount > asset.amount + 1e-8) {
        failure = new Error(`موجودی کافی نیست. حداکثر مقدار قابل فروش ${asset.amount.toLocaleString('fa-IR')} ${asset.unit} است.`)
        transaction.abort()
        return
      }

      const nextAmount = input.type === 'buy' ? asset.amount + input.amount : Math.max(0, asset.amount - input.amount)
      let nextValue = asset.totalValueToman

      if (asset.category === 'market' && currentMarketRateToman !== null && Number.isFinite(currentMarketRateToman) && currentMarketRateToman > 0) {
        nextValue = nextAmount * currentMarketRateToman
      } else if (input.type === 'buy') {
        nextValue = asset.totalValueToman + input.totalValueToman
      } else {
        nextValue = asset.amount > 0 ? asset.totalValueToman * (nextAmount / asset.amount) : 0
      }

      // Weighted-average cost basis: every buy increases basis; each sale removes
      // the average cost of the units sold and realizes the difference to proceeds.
      const currentCostBasis = typeof asset.costBasisToman === 'number'
        ? Math.max(0, asset.costBasisToman)
        : Math.max(0, asset.totalValueToman)
      const costBasisResult = calculateCostBasisAfterTransaction({
        type: input.type,
        currentCostBasisToman: currentCostBasis,
        currentAmount: asset.amount,
        transactionAmount: input.amount,
        transactionValueToman: input.totalValueToman,
      })
      const nextCostBasis = costBasisResult.costBasisAfterToman
      const realizedProfitLossToman = costBasisResult.realizedProfitLossToman
      const costBasisRemovedToman = costBasisResult.costBasisRemovedToman

      const updatedAsset: UserAsset = {
        ...asset,
        amount: nextAmount,
        totalValueToman: Math.max(0, nextValue),
        costBasisToman: nextCostBasis,
        costBasisEstimated: asset.costBasisEstimated ?? true,
        hasTrackedTransactions: true,
        updatedAt: now,
      }

      savedTransaction = {
        ...input,
        id: crypto.randomUUID(),
        assetName: asset.name,
        marketAssetId: asset.marketAssetId,
        unit: asset.unit,
        amountAfter: nextAmount,
        totalValueAfterToman: updatedAsset.totalValueToman,
        realizedProfitLossToman: input.type === 'sell' ? realizedProfitLossToman : 0,
        costBasisRemovedToman: input.type === 'sell' ? costBasisRemovedToman : 0,
        createdAt: now,
      }

      assetStore.put(updatedAsset)
      transactionStore.add(savedTransaction)
    }

    request.onerror = () => {
      failure = request.error instanceof Error ? request.error : new Error('خواندن دارایی برای ثبت معامله ناموفق بود.')
      transaction.abort()
    }

    transaction.oncomplete = () => {
      database.close()
      if (savedTransaction) resolve(savedTransaction)
      else reject(new Error('ثبت معامله انجام نشد.'))
    }
    transaction.onerror = () => {
      database.close()
      reject(failure ?? transaction.error ?? new Error('ثبت معامله ناموفق بود.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(failure ?? transaction.error ?? new Error('ثبت معامله لغو شد.'))
    }
  })
}


/** Read income and expense entries without mixing them with asset buy/sell trades. */
export async function getCashFlowTransactions(): Promise<CashFlowTransaction[]> {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(CASH_FLOW_STORE_NAME, 'readonly')
    const request = transaction.objectStore(CASH_FLOW_STORE_NAME).getAll()
    request.onsuccess = () => {
      const items = request.result as CashFlowTransaction[]
      resolve(items.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)))
    }
    request.onerror = () => reject(request.error ?? new Error('خواندن تراکنش‌های مالی ناموفق بود.'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => database.close()
  })
}

/** Save one income/expense entry in IndexedDB. */
export async function recordCashFlowTransaction(input: CashFlowTransactionInput): Promise<CashFlowTransaction> {
  const amount = Math.round(input.amountToman)
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('مبلغ تراکنش باید بیشتر از صفر باشد.')
  }
  if (input.type !== 'income' && input.type !== 'expense') {
    throw new Error('نوع تراکنش معتبر نیست.')
  }
  if (!input.category.trim()) {
    throw new Error('انتخاب دسته‌بندی الزامی است.')
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(new Date(`${input.date}T12:00:00`).getTime())) {
    throw new Error('تاریخ انتخاب‌شده معتبر نیست.')
  }

  const database = await openDatabase()
  const saved: CashFlowTransaction = {
    ...input,
    category: input.category.trim(),
    description: input.description.trim(),
    amountToman: amount,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  }

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(CASH_FLOW_STORE_NAME, 'readwrite')
    transaction.objectStore(CASH_FLOW_STORE_NAME).add(saved)
    transaction.oncomplete = () => {
      database.close()
      resolve(saved)
    }
    transaction.onerror = () => {
      database.close()
      reject(transaction.error ?? new Error('ذخیره تراکنش مالی ناموفق بود.'))
    }
    transaction.onabort = () => {
      database.close()
      reject(transaction.error ?? new Error('ذخیره تراکنش مالی لغو شد.'))
    }
  })
}
