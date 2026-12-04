import { describe, it, expect } from 'vitest'
import { createShell } from './index'

const text = (r: { lines: { text: string }[] }) => r.lines.map(l => l.text).join('\n')
const bat = (sh: ReturnType<typeof createShell>, name: string, body: string[]) =>
  sh.fs.writeFile(sh.resolve(name), body.join('\r\n') + '\r\n')

describe('if', () => {
  it('exist / not exist / else', () => {
    const sh = createShell()
    sh.run('cd Documents')
    expect(text(sh.run('if exist notes.txt echo есть'))).toBe('есть')
    expect(text(sh.run('if not exist nope.txt echo нет'))).toBe('нет')
    expect(text(sh.run('if exist nope.txt (echo да) else (echo нет)'))).toBe('нет')
    expect(text(sh.run('if exist *.docx echo docx'))).toBe('docx')
  })
  it('string compare and /i', () => {
    const sh = createShell()
    sh.run('set a=Вася')
    expect(text(sh.run('if "%a%"=="Вася" echo привет'))).toBe('привет')
    expect(text(sh.run('if "%a%"=="вася" echo нет'))).toBe('')
    expect(text(sh.run('if /i "%a%"=="вася" echo да'))).toBe('да')
    expect(text(sh.run('if %a%==Вася echo ok& echo two'))).toBe('ok\ntwo')
  })
  it('numbers, defined, errorlevel', () => {
    const sh = createShell()
    sh.run('set /a n=15')
    expect(text(sh.run('if %n% GTR 10 echo больше'))).toBe('больше')
    expect(text(sh.run('if %n% LSS 10 (echo меньше) else (echo не меньше)'))).toBe('не меньше')
    expect(text(sh.run('if defined n echo есть'))).toBe('есть')
    sh.run('cd nowhere')
    expect(text(sh.run('if errorlevel 1 echo ошибка'))).toBe('ошибка')
  })
})

describe('for', () => {
  it('files, words, /l', () => {
    const sh = createShell()
    sh.run('cd Downloads')
    expect(text(sh.run('for %i in (*.jpg) do @echo %i'))).toBe('photo_01.jpg\nphoto_02.jpg')
    expect(text(sh.run('for %x in (a b c) do @echo [%x]'))).toBe('[a]\n[b]\n[c]')
    expect(text(sh.run('for /l %n in (1,1,3) do @echo %n'))).toBe('1\n2\n3')
    expect(text(sh.run('for %f in (*.jpg) do @echo %~nf'))).toBe('photo_01\nphoto_02')
  })
  it('echoes body without @', () => {
    const sh = createShell()
    const t = text(sh.run('for %i in (a) do echo %i'))
    expect(t).toContain('>echo a')
  })
  it('does real work', () => {
    const sh = createShell()
    sh.run('cd Downloads')
    sh.run('md jpg')
    sh.run('for %f in (*.jpg) do @copy %f jpg > nul')
    expect(sh.fs.list('C:\\Users\\user\\Downloads\\jpg').length).toBe(2)
    sh.run('for /l %i in (1,1,3) do @echo n%i>> lines.txt')
    expect(text(sh.run('type lines.txt'))).toBe('n1\nn2\nn3')
  })
  it('/d and /f', () => {
    const sh = createShell()
    expect(text(sh.run('for /d %d in (*) do @echo %d'))).toContain('Documents')
    sh.run('echo Анна,25> people.csv')
    sh.run('echo Олег,31>> people.csv')
    expect(text(sh.run('for /f "tokens=1,2 delims=," %a in (people.csv) do @echo %a - %b'))).toBe('Анна - 25\nОлег - 31')
  })
})

describe('batch files', () => {
  it('args, labels, goto, exit /b', () => {
    const sh = createShell()
    bat(sh, 'greet.bat', [
      '@echo off',
      'if "%1"=="" goto noname',
      'echo Привет, %1!',
      'goto :eof',
      ':noname',
      'echo Укажи имя'
    ])
    expect(text(sh.run('greet Костя'))).toBe('Привет, Костя!')
    expect(text(sh.run('greet'))).toBe('Укажи имя')
    expect(sh.echoOn).toBe(true)
  })
  it('loops with goto and set /a', () => {
    const sh = createShell()
    bat(sh, 'count.bat', [
      '@echo off',
      'set /a i=0',
      ':loop',
      'set /a i+=1 > nul',
      'echo %i%',
      'if %i% LSS 3 goto loop',
      'echo готово'
    ])
    expect(text(sh.run('count'))).toBe('0\n1\n2\n3\nготово')
  })
  it('multi-line blocks and for with %%', () => {
    const sh = createShell()
    bat(sh, 'list.bat', [
      '@echo off',
      'for %%f in (Downloads\\*.jpg) do (',
      '  echo файл: %%~nxf',
      ')',
      'if exist Documents (',
      '  echo документы на месте',
      ') else (',
      '  echo нет',
      ')'
    ])
    expect(text(sh.run('list'))).toBe('файл: photo_01.jpg\nфайл: photo_02.jpg\nдокументы на месте')
  })
  it('pauses on set /p and continues', () => {
    const sh = createShell()
    bat(sh, 'ask.bat', ['@echo off', 'echo Старт', 'set /p name=Как тебя зовут? ', 'echo Привет, %name%', 'pause', 'echo Конец'])
    const r1 = sh.run('ask')
    expect(text(r1)).toBe('Старт')
    expect(r1.ask).toContain('Как тебя зовут?')
    const r2 = sh.run('Костя')
    expect(text(r2)).toBe('Привет, Костя')
    expect(r2.ask).toContain('Для продолжения')
    const r3 = sh.run('')
    expect(text(r3)).toBe('Конец')
    expect(r3.ask).toBeUndefined()
    expect(sh.frames.length).toBe(0)
  })
  it('marks batch runs and goto outside batch fails', () => {
    const sh = createShell()
    bat(sh, 'a.bat', ['@echo hi'])
    const r = sh.run('a')
    expect(r.commands.some(c => c.kind === 'batch')).toBe(true)
    expect(text(sh.run('goto x'))).toContain('вне пакетного')
  })
  it('notepad asks the UI to edit', () => {
    const sh = createShell()
    expect(sh.run('notepad test.bat').edit).toBe('C:\\Users\\user\\test.bat')
  })
})

describe('network', () => {
  it('release breaks ping, renew fixes it', () => {
    const sh = createShell()
    sh.run('ipconfig /release')
    expect(text(sh.run('ping 8.8.8.8'))).toContain('сбой передачи')
    sh.run('ipconfig /renew')
    expect(text(sh.run('ping 8.8.8.8'))).toContain('получено = 4')
  })
})

import { explainError } from './explain'
describe('explain', () => {
  it('suggests commands and layout fixes', () => {
    const sh = createShell()
    const err = (line: string) => sh.run(line).lines.find(l => l.kind === 'err')!.text
    expect(explainError(sh, 'dri', err('dri'))).toContain('dir')
    expect(explainError(sh, 'вшк', err('вшк'))).toContain('раскладка')
    expect(explainError(sh, 'rd', err('rd Documents'))).toContain('/s')
  })
})

describe('set /p keeps the question as written', () => {
  it('trailing space survives in a batch file', () => {
    const sh = createShell()
    sh.fs.writeFile(sh.resolve('q.bat'), '@echo off\r\nset /p n=Имя? \r\necho [%n%]\r\n')
    expect(sh.run('q').ask).toBe('Имя? ')
  })
})
