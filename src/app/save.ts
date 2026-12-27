// Сохранение в localStorage. Профиль и забег лежат отдельно, у каждого своя версия.
declare const __GAME__: string
/** Все игры открываются с одного адреса, и хранилище браузера у них общее. Поэтому любое имя в нём начинается с имени игры из package.json. В тестах сборки нет, там игра зовётся test. */
export const own = (name: string) => `${typeof __GAME__ === 'string' ? __GAME__ : 'test'}.${name}`

export interface Slot<T> {
  load(): T | null
  save(value: T): void
  clear(): void
}

/** migrate получает данные старой версии и возвращает новые или null, если перенести нельзя. */
export function slot<T>(name: string, version: number, migrate?: (old: unknown, from: number) => T | null): Slot<T> {
  const key = own(name)
  return {
    load() {
      try {
        const raw = localStorage.getItem(key)
        if (!raw) return null
        const box = JSON.parse(raw) as { v: number; data: unknown }
        if (box.v === version) return box.data as T
        return migrate ? migrate(box.data, box.v) : null
      } catch {
        return null
      }
    },
    save(value) {
      try {
        localStorage.setItem(key, JSON.stringify({ v: version, data: value }))
      } catch {
        // Хранилище переполнено или закрыто настройками браузера: игра продолжается без сохранения.
      }
    },
    clear() {
      try { localStorage.removeItem(key) } catch { /* см. выше */ }
    },
  }
}

/** Что игрок уже видел: подсказки, карточки «Новое». Список переживает забеги и перезагрузку. */
export interface Seen { has(id: string): boolean; add(...ids: string[]): void; drop(...ids: string[]): void; clear(): void }
export function seen(name: string): Seen {
  const box = slot<string[]>(name, 1), ids = new Set(box.load()), keep = () => box.save([...ids])
  return {
    has: (id) => ids.has(id),
    add(...more) { for (const id of more) ids.add(id); keep() },
    drop(...old) { for (const id of old) ids.delete(id); keep() },
    clear() { ids.clear(); box.clear() },
  }
}
