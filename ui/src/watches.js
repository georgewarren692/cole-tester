// Every Apple Watch: its name, case sizes with the screen's pixels, chip and storage (Apple's published figures), and
// which one each of Apple's own identifiers is. GPS then cellular, small then large.
const S38 = { 38: '272 x 340', 42: '312 x 390' }, S40 = { 40: '324 x 394', 44: '368 x 448' }
const S41 = { 41: '352 x 430', 45: '396 x 484' }, S42 = { 42: '374 x 446', 46: '416 x 496' }
const U1 = { 49: '410 x 502' }, U3 = { 49: '422 x 514' }

export const WATCHES = {
  'Series 12': { sizes: S42, chip: 'S11', storage: '64 GB' }, 'Ultra 4': { sizes: U3, chip: 'S11', storage: '64 GB' },
  'Series 11': { sizes: S42, chip: 'S10', storage: '64 GB' }, 'Ultra 3': { sizes: U3, chip: 'S10', storage: '64 GB' }, 'SE 3': { sizes: S40, chip: 'S10', storage: '64 GB' },
  'Series 10': { sizes: S42, chip: 'S10', storage: '64 GB' },
  'Ultra 2': { sizes: U1, chip: 'S9', storage: '64 GB' }, 'Series 9': { sizes: S41, chip: 'S9', storage: '64 GB' },
  Ultra: { sizes: U1, chip: 'S8', storage: '32 GB' }, 'Series 8': { sizes: S41, chip: 'S8', storage: '32 GB' }, 'SE (2nd gen)': { sizes: S40, chip: 'S8', storage: '32 GB' },
  'Series 7': { sizes: S41, chip: 'S7', storage: '32 GB' }, 'Series 6': { sizes: S40, chip: 'S6', storage: '32 GB' }, 'SE (1st gen)': { sizes: S40, chip: 'S5', storage: '32 GB' },
  'Series 5': { sizes: S40, chip: 'S5', storage: '32 GB' }, 'Series 4': { sizes: S40, chip: 'S4', storage: '16 GB' },
  'Series 3': { sizes: S38, chip: 'S3' }, // 8 GB, or 16 GB with cellular
  'Series 2': { sizes: S38, chip: 'S2', storage: '8 GB' }, 'Series 1': { sizes: S38, chip: 'S1P', storage: '8 GB' }, '1st generation': { sizes: S38, chip: 'S1', storage: '8 GB' },
}
export const storageOf = (model, link) => (model === 'Series 3' ? { GPS: '8 GB', 'GPS + Cellular': '16 GB' }[link] : WATCHES[model]?.storage) || ''

const IDS = {}
const G = 'GPS', C = 'GPS + Cellular'
const add = (model, rows) => rows.forEach(([id, size, link]) => { IDS['Watch' + id] = { model, size: String(size), link } })
const four = (model, major, first, s, l) => add(model, [[`${major},${first}`, s, G], [`${major},${first + 1}`, l, G], [`${major},${first + 2}`, s, C], [`${major},${first + 3}`, l, C]])
add('1st generation', [['1,1', 38, G], ['1,2', 42, G]])
add('Series 1', [['2,6', 38, G], ['2,7', 42, G]])
add('Series 2', [['2,3', 38, G], ['2,4', 42, G]])
add('Series 3', [['3,1', 38, C], ['3,2', 42, C], ['3,3', 38, G], ['3,4', 42, G]])
four('Series 4', 4, 1, 40, 44)
four('Series 5', 5, 1, 40, 44)
four('SE (1st gen)', 5, 9, 40, 44)
four('Series 6', 6, 1, 40, 44)
four('Series 7', 6, 6, 41, 45)
four('SE (2nd gen)', 6, 10, 40, 44)
four('Series 8', 6, 14, 41, 45)
four('Series 9', 7, 1, 41, 45)
four('Series 10', 7, 8, 42, 46)
four('SE 3', 7, 13, 40, 44)
four('Series 11', 7, 17, 42, 46)
four('Series 12', 8, 2, 42, 46)
add('Ultra', [['6,18', 49, C]]); add('Ultra 2', [['7,5', 49, C]]); add('Ultra 3', [['7,12', 49, C]]); add('Ultra 4', [['8,1', 49, C]])
export const byType = (type) => IDS[type] || null
