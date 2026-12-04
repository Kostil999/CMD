import { describe, it, expect } from 'vitest'
import { createShell } from './index'

const text = (r: { lines: { text: string }[] }) => r.lines.map(l => l.text).join('\n')

describe('shell basics', () => {
  it('starts in user profile and cd works', () => {
    const sh = createShell()
    expect(sh.cwd).toBe('C:\\Users\\user')
    sh.run('cd documents')
    expect(sh.cwd).toBe('C:\\Users\\user\\Documents')
    sh.run('cd..')
    expect(sh.cwd).toBe('C:\\Users\\user')
    sh.run('cd \\')
    expect(sh.cwd).toBe('C:\\')
    expect(text(sh.run('cd nope'))).toContain('Системе не удается найти указанный путь')
  })

  it('cd handles spaces without quotes', () => {
    const sh = createShell()
    sh.run('cd C:\\Program Files')
    expect(sh.cwd).toBe('C:\\Program Files')
  })

  it('unknown command', () => {
    const sh = createShell()
    const r = sh.run('dri')
    expect(text(r)).toContain('не является внутренней или внешней')
    expect(sh.errorlevel).toBe(9009)
  })

  it('echo and redirection', () => {
    const sh = createShell()
    sh.run('echo привет>hello.txt')
    sh.run('echo мир>>hello.txt')
    expect(text(sh.run('type hello.txt'))).toBe('привет\r\nмир'.replace(/\r/g, ''))
    expect(text(sh.run('echo.'))).toBe('')
    expect(text(sh.run('echo 5 ^> 3'))).toBe('5 > 3')
  })

  it('md, dir, rd', () => {
    const sh = createShell()
    sh.run('md games\\retro')
    expect(sh.fs.isDir('C:\\Users\\user\\games\\retro')).toBe(true)
    expect(text(sh.run('dir /b'))).toContain('games')
    expect(text(sh.run('rd games'))).toContain('Папка не пуста')
    const r = sh.run('rd /s games')
    expect(r.ask).toContain('Вы уверены')
    sh.run('y')
    expect(sh.fs.get('C:\\Users\\user\\games')).toBeUndefined()
  })

  it('copy, ren, move, del', () => {
    const sh = createShell()
    sh.run('cd Documents')
    expect(text(sh.run('copy notes.txt backup.txt'))).toMatch(/Скопировано файлов:\s+1\./)
    sh.run('ren backup.txt old.txt')
    expect(sh.fs.isFile('C:\\Users\\user\\Documents\\old.txt')).toBe(true)
    sh.run('move old.txt Работа')
    expect(sh.fs.isFile('C:\\Users\\user\\Documents\\Работа\\old.txt')).toBe(true)
    sh.run('del Работа\\old.txt')
    expect(sh.fs.get('C:\\Users\\user\\Documents\\Работа\\old.txt')).toBeUndefined()
  })

  it('wildcards', () => {
    const sh = createShell()
    sh.run('cd Downloads')
    expect(text(sh.run('dir /b *.jpg'))).toBe('photo_01.jpg\nphoto_02.jpg')
    sh.run('md pics')
    sh.run('copy *.jpg pics')
    expect(sh.fs.list('C:\\Users\\user\\Downloads\\pics').length).toBe(2)
    sh.run('ren pics\\*.jpg *.png')
    expect(text(sh.run('dir /b pics'))).toBe('photo_01.png\nphoto_02.png')
  })

  it('pipes and find', () => {
    const sh = createShell()
    expect(text(sh.run('tasklist | find "chrome"')).split('\n').length).toBe(2)
    expect(text(sh.run('type Documents\\notes.txt | find /c "а"'))).toBe('2')
    expect(text(sh.run('dir /b Downloads | find /i "PHOTO"'))).toBe('photo_01.jpg\nphoto_02.jpg')
  })

  it('&& and ||', () => {
    const sh = createShell()
    expect(text(sh.run('cd nope && echo ok || echo fail'))).toContain('fail')
    expect(text(sh.run('cd . && echo ok'))).toBe('ok')
  })

  it('variables and set /a', () => {
    const sh = createShell()
    sh.run('set name=Костя')
    expect(text(sh.run('echo Привет, %name%!'))).toBe('Привет, Костя!')
    expect(text(sh.run('set /a 2+3*4'))).toBe('14')
    sh.run('set /a x=10')
    sh.run('set /a x+=5')
    expect(sh.env.X).toBe('15')
    expect(text(sh.run('echo %name:~0,3%'))).toBe('Кос')
  })

  it('bat files run', () => {
    const sh = createShell()
    sh.run('echo @echo off>hi.bat')
    sh.run('echo echo Hello from bat>>hi.bat')
    expect(text(sh.run('hi'))).toBe('Hello from bat')
  })

  it('ping and ipconfig', () => {
    const sh = createShell()
    expect(text(sh.run('ping google.com'))).toContain('получено = 4')
    expect(text(sh.run('ping nowhere.zz'))).toContain('не удалось обнаружить узел')
    expect(text(sh.run('ipconfig'))).toContain('192.168.178.24')
  })

  it('help lists commands', () => {
    const sh = createShell()
    const t = text(sh.run('help'))
    expect(t).toContain('DIR')
    expect(t).toContain('XCOPY')
    expect(text(sh.run('dir /?'))).toContain('/B')
  })

  it('cls clears', () => {
    const sh = createShell()
    expect(sh.run('cls').clear).toBe(true)
  })
})
