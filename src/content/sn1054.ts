// The replay is a teaching diagram, never passed to the modern simulation clock.
export const sn1054 = {
  id: 'event:sn1054',
  reference: 'hip:26451',
  remnant: 'dso:M1',
  center: [(5 + 34 / 60 + 32.53 / 3600) * 15, 22 + 54.87 / 3600] as const,
  sourceIds: ['HS04', 'HS05', 'HS17'],
  credit:
    'NASA, ESA and Allison Loll/Jeff Hester (Arizona State University). Acknowledgement: Davide De Martin (ESA/Hubble)',
  evidence:
    '据 NASA APOD《Dawn of the Crab》（2025-08-08，Bradley E. Schaefer）转述，北宋天文官在晨间于天关附近发现客星，白昼可见约 23 天。',
}
