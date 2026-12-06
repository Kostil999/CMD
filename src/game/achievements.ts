// Achievements: checked against progress after every change.
import { WORLDS, stories, pro } from '../content'
import { streak, worldComplete, type Progress } from './index'

export interface Achievement {
  id: string
  title: string
  desc: string
  /** Short emblem drawn on the badge */
  glyph: string
  test: (p: Progress) => boolean
}

const perfectWorld = (p: Progress, id: string) => {
  const w = WORLDS.find(x => x.id === id)
  return !!w && w.missions.length > 0 && w.missions.every(m => (p.missions[m.id] ?? 0) === 3)
}
const done = (id: string) => (p: Progress) => { const w = WORLDS.find(x => x.id === id); return !!w && worldComplete(p, w) }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first', title: 'Первая команда', desc: 'Выполнить первую команду', glyph: '>_', test: p => p.stats.lines >= 1 },
  { id: 'w1', title: 'Первые шаги', desc: 'Пройти первый мир с испытанием', glyph: 'C:', test: done('w1') },
  { id: 'w2', title: 'Хозяин файлов', desc: 'Пройти мир Файлы и папки', glyph: 'md', test: done('w2') },
  { id: 'w3', title: 'Сантехник данных', desc: 'Пройти мир Поток данных', glyph: '|', test: done('w3') },
  { id: 'w4', title: 'Скриптописец', desc: 'Пройти мир Переменные и скрипты', glyph: '%', test: done('w4') },
  { id: 'w5', title: 'Сетевик', desc: 'Пройти мир Сеть', glyph: 'ping', test: done('w5') },
  { id: 'w6', title: 'Укротитель процессов', desc: 'Пройти мир Система и процессы', glyph: 'PID', test: done('w6') },
  { id: 'w7', title: 'Администратор', desc: 'Пройти мир Режим администратора', glyph: '#', test: done('w7') },
  { id: 'pro', title: 'Мастер', desc: 'Решить все Задачи мастера', glyph: 'PRO', test: p => pro.missions.every(m => (p.missions[m.id] ?? 0) > 0) },
  { id: 'pro3', title: 'Безупречный мастер', desc: 'Собрать все звезды в Задачах мастера', glyph: 'PRO3', test: p => pro.missions.every(m => (p.missions[m.id] ?? 0) === 3) },
  { id: 'marathon20', title: 'Марафонец', desc: 'Решить 20 задач в одном марафоне', glyph: '42', test: p => p.marathonBest >= 20 },
  { id: 'marathon50', title: 'Железный', desc: 'Решить 50 задач в одном марафоне', glyph: 'M50', test: p => p.marathonBest >= 50 },
  { id: 'hard10', title: 'Без страховки', desc: 'Решить 10 сложных упражнений', glyph: 'H', test: p => p.stats.hard >= 10 },
  { id: 'deck50', title: 'Ходячий справочник', desc: 'Освоить 50 разных команд', glyph: '50', test: p => p.deck.length >= 50 },
  { id: 'legend', title: 'Легенда', desc: 'Получить звание Легенда cmd', glyph: 'L', test: p => p.xp >= 3200 },
  { id: 'absolute', title: 'Абсолют', desc: 'Получить высшее звание', glyph: 'A', test: p => p.xp >= 14000 },
  { id: 'bat', title: 'Первый bat-файл', desc: 'Запустить собственный скрипт', glyph: '.bat', test: p => p.stats.bats >= 1 },
  { id: 'perfect', title: 'Ни одной подсказки', desc: 'Собрать все звезды в испытании любого мира', glyph: '***', test: p => WORLDS.some(w => perfectWorld(p, w.id)) },
  { id: 'streak3', title: 'Три дня подряд', desc: 'Заниматься 3 дня без перерыва', glyph: '3', test: p => streak(p.days) >= 3 },
  { id: 'streak7', title: 'Неделя в консоли', desc: 'Заниматься 7 дней подряд', glyph: '7', test: p => streak(p.days) >= 7 },
  { id: 'streak30', title: 'Месяц без пропусков', desc: 'Заниматься 30 дней подряд', glyph: '30', test: p => streak(p.days) >= 30 },
  { id: 'deck10', title: 'Десятка', desc: 'Освоить 10 разных команд', glyph: '10', test: p => p.deck.length >= 10 },
  { id: 'deck25', title: 'Полный арсенал', desc: 'Освоить 25 разных команд', glyph: '25', test: p => p.deck.length >= 25 },
  { id: 'daily5', title: 'Привычка', desc: 'Решить 5 ежедневных задач', glyph: 'D5', test: p => p.stats.daily >= 5 },
  { id: 'review10', title: 'Ничего не забыл', desc: 'Пройти 10 упражнений на повторение', glyph: 'R', test: p => p.stats.review >= 10 },
  { id: 'speed8', title: 'Быстрые пальцы', desc: 'Решить 8 задач в скоростном режиме', glyph: '8s', test: p => p.speedBest >= 8 },
  { id: 'speed15', title: 'Молния', desc: 'Решить 15 задач в скоростном режиме', glyph: '15', test: p => p.speedBest >= 15 },
  { id: 'fixer', title: 'Мастер на все руки', desc: 'Решить все задачи Почини систему', glyph: 'SOS', test: p => stories.missions.every(m => (p.missions[m.id] ?? 0) > 0) },
  { id: 'errors', title: 'Учусь на ошибках', desc: 'Получить 50 сообщений об ошибке и не сдаться', glyph: '!', test: p => p.stats.errors >= 50 },
  { id: 'sandbox', title: 'Исследователь', desc: 'Выполнить 100 команд в песочнице', glyph: '100', test: p => p.stats.sandbox >= 100 },
  { id: 'xp1000', title: 'Тысяча опыта', desc: 'Набрать 1000 XP', glyph: 'XP', test: p => p.xp >= 1000 }
]

export function newAchievements(p: Progress): Achievement[] {
  return ACHIEVEMENTS.filter(a => !p.achievements.includes(a.id) && a.test(p))
}
