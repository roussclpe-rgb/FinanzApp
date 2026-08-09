const dateParts = (date, timeZone) => {
  const formatter = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
  return Object.fromEntries(formatter.formatToParts(date).filter(({ type }) => type !== 'literal').map(({ type, value }) => [type, value]))
}

const dateKey = (date, timeZone) => {
  const { year, month, day } = dateParts(date, timeZone)
  return `${year}-${month}-${day}`
}

const previousDateKey = (date, timeZone) => {
  const { year, month, day } = dateParts(date, timeZone)
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day) - 1)).toISOString().slice(0, 10)
}

const dateFormatter = (locale, timeZone) => new Intl.DateTimeFormat(locale, { timeZone, day: 'numeric', month: 'long', year: 'numeric' })
const timeFormatter = (locale, timeZone) => new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export function groupMovementHistory({ movements, accounts, spaces, now = new Date(), locale = 'es-PE', timeZone } = {}) {
  const accountsById = new Map(accounts.map((account) => [account.id, account]))
  const spacesById = new Map(spaces.map((space) => [space.id, space]))
  const todayKey = dateKey(now, timeZone)
  const yesterdayKey = previousDateKey(now, timeZone)
  const fullDate = dateFormatter(locale, timeZone)
  const time = timeFormatter(locale, timeZone)
  const groupsByKey = new Map()

  for (const movement of [...movements].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    const createdAt = new Date(movement.createdAt)
    const key = dateKey(createdAt, timeZone)
    const account = accountsById.get(movement.accountId)
    const group = groupsByKey.get(key) ?? { key, label: key === todayKey ? 'Hoy' : key === yesterdayKey ? 'Ayer' : fullDate.format(createdAt), movements: [] }
    group.movements.push({
      ...movement,
      accountName: account?.name ?? 'Cuenta no disponible',
      spaceName: account ? spacesById.get(account.spaceId)?.name ?? null : null,
      category: movement.type === 'expense' && movement.category ? movement.category : null,
      concept: movement.concept?.trim() || null,
      timeLabel: time.format(createdAt),
    })
    groupsByKey.set(key, group)
  }

  return [...groupsByKey.values()]
}
