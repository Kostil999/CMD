// Simulated Windows internals beyond files: rights, registry, services, scheduled tasks,
// permissions, firewall, network connections, disks. Pure TS, cloned together with the shell.

export interface RegValue { type: string; data: string }

export interface Service {
  name: string
  display: string
  state: 'RUNNING' | 'STOPPED'
  start: 'auto' | 'demand' | 'disabled'
  path: string
  /** Critical services cannot be stopped */
  critical?: boolean
}

export interface SchedTask {
  name: string
  run: string
  schedule: string
  time: string
  enabled: boolean
  lastResult?: number
}

export interface FwRule { name: string; dir: 'in' | 'out'; action: 'allow' | 'block'; protocol: string; port?: string; program?: string }

export interface Conn { proto: 'TCP' | 'UDP'; local: string; remote: string; state: string; pid: number }

export interface Volume { letter: string; label: string; fs: string; sizeGb: number; kind: string; disk: number }

export interface Disk { n: number; sizeGb: number; model: string; clean?: boolean; partitions: number }

export interface Account { name: string; full?: string; admin: boolean; active: boolean }

export interface SysState {
  admin: boolean
  /** Lowercased full key path -> { display path, values } */
  reg: Record<string, { path: string; values: Record<string, RegValue> }>
  services: Service[]
  tasks: SchedTask[]
  /** Extra permission entries by lowercased path: "DESKTOP-CMD\\user:(R)" and deny entries with "(DENY)" */
  acl: Record<string, string[]>
  /** Paths where inherited permissions were removed */
  noInherit: string[]
  firewall: boolean
  rules: FwRule[]
  conns: Conn[]
  /** Hostnames resolved by ping and friends (ipconfig /displaydns) */
  dns: Record<string, string>
  shutdown: string | null
  disks: Disk[]
  volumes: Volume[]
  accounts: Account[]
  /** System file damage that SFC repairs */
  corrupt: string[]
  /** Disk errors that CHKDSK /F fixes */
  badSectors: boolean
  /** Letter of the volume with errors (default E) */
  badVolume?: string
  /** CHKDSK /F on C: scheduled for the next reboot */
  chkdskPending: boolean
}

const REG_DEFAULT: [string, Record<string, RegValue>][] = [
  ['HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', {
    OneDrive: { type: 'REG_SZ', data: '"C:\\Program Files\\Microsoft OneDrive\\OneDrive.exe" /background' }
  }],
  ['HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced', {
    HideFileExt: { type: 'REG_DWORD', data: '0x1' },
    Hidden: { type: 'REG_DWORD', data: '0x2' }
  }],
  ['HKEY_CURRENT_USER\\Control Panel\\Desktop', {
    Wallpaper: { type: 'REG_SZ', data: 'C:\\Windows\\Web\\Wallpaper\\Windows\\img0.jpg' },
    MenuShowDelay: { type: 'REG_SZ', data: '400' }
  }],
  ['HKEY_CURRENT_USER\\Console', {
    QuickEdit: { type: 'REG_DWORD', data: '0x1' },
    FontSize: { type: 'REG_DWORD', data: '0x100000' }
  }],
  ['HKEY_CURRENT_USER\\Environment', {
    TEMP: { type: 'REG_EXPAND_SZ', data: '%USERPROFILE%\\AppData\\Local\\Temp' }
  }],
  ['HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run', {
    SecurityHealth: { type: 'REG_EXPAND_SZ', data: '%windir%\\system32\\SecurityHealthSystray.exe' }
  }],
  ['HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', {
    ProductName: { type: 'REG_SZ', data: 'Windows 11 Pro' },
    CurrentBuild: { type: 'REG_SZ', data: '22631' },
    DisplayVersion: { type: 'REG_SZ', data: '23H2' },
    RegisteredOwner: { type: 'REG_SZ', data: 'user' }
  }],
  ['HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Terminal Server', {
    fDenyTSConnections: { type: 'REG_DWORD', data: '0x1' }
  }]
]

const SERVICES: Service[] = [
  { name: 'Spooler', display: 'Диспетчер печати', state: 'RUNNING', start: 'auto', path: 'C:\\Windows\\System32\\spoolsv.exe' },
  { name: 'wuauserv', display: 'Центр обновления Windows', state: 'RUNNING', start: 'demand', path: 'C:\\Windows\\system32\\svchost.exe -k netsvcs -p' },
  { name: 'BITS', display: 'Фоновая интеллектуальная служба передачи (BITS)', state: 'RUNNING', start: 'demand', path: 'C:\\Windows\\System32\\svchost.exe -k netsvcs -p' },
  { name: 'WSearch', display: 'Windows Search', state: 'RUNNING', start: 'auto', path: 'C:\\Windows\\system32\\SearchIndexer.exe /Embedding' },
  { name: 'Dnscache', display: 'DNS-клиент', state: 'RUNNING', start: 'auto', path: 'C:\\Windows\\system32\\svchost.exe -k NetworkService -p', critical: true },
  { name: 'W32Time', display: 'Служба времени Windows', state: 'STOPPED', start: 'demand', path: 'C:\\Windows\\system32\\svchost.exe -k LocalService' },
  { name: 'TermService', display: 'Службы удаленных рабочих столов', state: 'STOPPED', start: 'demand', path: 'C:\\Windows\\System32\\svchost.exe -k NetworkService' },
  { name: 'RpcSs', display: 'Удаленный вызов процедур (RPC)', state: 'RUNNING', start: 'auto', path: 'C:\\Windows\\system32\\svchost.exe -k rpcss -p', critical: true }
]

const CONNS: Conn[] = [
  { proto: 'TCP', local: '0.0.0.0:135', remote: '0.0.0.0:0', state: 'LISTENING', pid: 1044 },
  { proto: 'TCP', local: '0.0.0.0:445', remote: '0.0.0.0:0', state: 'LISTENING', pid: 4 },
  { proto: 'TCP', local: '192.168.178.24:52114', remote: '142.250.185.78:443', state: 'ESTABLISHED', pid: 3312 },
  { proto: 'TCP', local: '192.168.178.24:52120', remote: '140.82.121.4:443', state: 'ESTABLISHED', pid: 3368 },
  { proto: 'TCP', local: '192.168.178.24:52133', remote: '77.88.55.242:443', state: 'TIME_WAIT', pid: 0 },
  { proto: 'UDP', local: '0.0.0.0:5353', remote: '*:*', state: '', pid: 1044 }
]

export function defaultSysState(): SysState {
  const reg: SysState['reg'] = {}
  for (const [path, values] of REG_DEFAULT) reg[path.toLowerCase()] = { path, values: structuredClone(values) }
  return {
    admin: false,
    reg,
    services: structuredClone(SERVICES),
    tasks: [
      { name: 'OneDrive Standalone Update Task', run: '"C:\\Program Files\\Microsoft OneDrive\\OneDriveStandaloneUpdater.exe"', schedule: 'ежедневно', time: '15:12', enabled: true, lastResult: 0 }
    ],
    acl: {},
    noInherit: [],
    firewall: true,
    rules: [],
    conns: structuredClone(CONNS),
    dns: {},
    shutdown: null,
    disks: [
      { n: 0, sizeGb: 476, model: 'Samsung SSD 980 500GB', partitions: 3 },
      { n: 1, sizeGb: 14, model: 'SanDisk Ultra USB Device', partitions: 1 }
    ],
    volumes: [
      { letter: 'C', label: '', fs: 'NTFS', sizeGb: 475, kind: 'Раздел', disk: 0 },
      { letter: 'E', label: 'FLASH', fs: 'FAT32', sizeGb: 14, kind: 'Сменный', disk: 1 }
    ],
    accounts: [
      { name: 'Администратор', admin: true, active: false },
      { name: 'Гость', admin: false, active: false },
      { name: 'user', admin: true, active: true }
    ],
    corrupt: [],
    badSectors: false,
    chkdskPending: false
  }
}

/** Short key names: HKLM\..., HKCU\... */
export function regPath(p: string): string {
  const s = p.replace(/^"|"$/g, '').replace(/\\+$/, '')
  return s
    .replace(/^HKLM(?=\\|$)/i, 'HKEY_LOCAL_MACHINE')
    .replace(/^HKCU(?=\\|$)/i, 'HKEY_CURRENT_USER')
    .replace(/^HKCR(?=\\|$)/i, 'HKEY_CLASSES_ROOT')
    .replace(/^HKU(?=\\|$)/i, 'HKEY_USERS')
}

export const ADMIN_TITLE = 'Администратор: Командная строка'
