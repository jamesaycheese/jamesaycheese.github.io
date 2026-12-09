// Exercise library: what to measure, how to count reps, what to check, and the demo animation.
//
// Check spec:
//   id    key of the check (text in i18n-ex.js)
//   m     measure name (see analysis.js measureFrame)
//   at    'start' (rest/stretched position), 'peak' (end of the working phase), 'rep' (whole rep), 'all' (holds)
//   agg   for 'rep'/'all': 'min' | 'max' | 'range' | 'absmax'
//   lim   [good, borderline]  (good > borderline means higher is better)
//   band  [[goodLo, goodHi], [warnLo, warnHi]]  (value must sit inside a range)
//   unit  '°' | 'cm' | '×' | 's'
// driver: the measure that moves most in each rep; sign +1 if it goes UP during the working phase.
// ecc: which half of the rep is the lowering (eccentric) phase, for the tempo check.
// Demo poses use absolute segment angles in degrees: 0 = up, 90 = forward (facing right), 180 = down.

const TEMPO = { id: 'tempo', lim: [1.2, 0.7], unit: 's' };
const TEMPO_FAST = { id: 'tempo', lim: [1.0, 0.6], unit: 's' };
const STAND = { T: 0, UA: 180, FA: 180, TH: 180, SH: 180 };

export const GROUPS = ['shoulders', 'chest', 'back', 'legs', 'arms', 'abs'];

export const EXERCISES = [
  // ---------------- Shoulders ----------------
  {
    id: 'dbPressStanding', group: 'shoulders', views: ['side', 'front'], driver: { m: 'h', sign: 1 }, ecc: 'fromPeak', press: true,
    checks: [
      { id: 'forearmVertical', m: 'forearm', at: 'start', abs: true, lim: [10, 20], unit: '°' },
      { id: 'armVertical', m: 'armTop', at: 'peak', abs: true, lim: [10, 20], unit: '°' },
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [160, 145], unit: '°' },
      { id: 'midfoot', m: 'midfootCm', at: 'peak', abs: true, lim: [6, 12], unit: 'cm', view: 'side' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      { id: 'kneesStraight', m: 'knee', at: 'rep', agg: 'min', lim: [165, 155], unit: '°', view: 'side' },
      { id: 'hipsStill', m: 'hipDrop', at: 'rep', agg: 'max', lim: [2.5, 5], unit: 'cm', view: 'front' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [4, 8], unit: 'cm', view: 'front' },
      { id: 'pressDepth' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'ankle', props: ['dumbbell'], front: { A: { UA: 100, FA: 180 }, B: { UA: 166, FA: 177 } }, A: { ...STAND, UA: 115, FA: 2 }, B: { ...STAND, UA: 4, FA: 2 } },
  },
  {
    id: 'dbPressSeated', group: 'shoulders', views: ['side', 'front'], driver: { m: 'h', sign: 1 }, ecc: 'fromPeak', press: true,
    checks: [
      { id: 'forearmVertical', m: 'forearm', at: 'start', abs: true, lim: [10, 20], unit: '°' },
      { id: 'armVertical', m: 'armTop', at: 'peak', abs: true, lim: [10, 20], unit: '°' },
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [160, 145], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [4, 8], unit: 'cm', view: 'front' },
      { id: 'pressDepth' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', seat: true, props: ['dumbbell', 'bench', 'backrest'], front: { A: { UA: 100, FA: 180 }, B: { UA: 166, FA: 177 } }, A: { T: 0, UA: 115, FA: 2, TH: 90, SH: 180 }, B: { T: 0, UA: 4, FA: 2, TH: 90, SH: 180 } },
  },
  {
    id: 'machinePress', group: 'shoulders', views: ['side', 'front'], driver: { m: 'h', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'forearmVertical', m: 'forearm', at: 'start', abs: true, lim: [12, 22], unit: '°' },
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [155, 140], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [4, 8], unit: 'cm', view: 'front' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', seat: true, props: ['handles', 'bench', 'backrest'], front: { A: { UA: 98, FA: 172 }, B: { UA: 160, FA: 172 } }, A: { T: 0, UA: 115, FA: 5, TH: 90, SH: 180 }, B: { T: 0, UA: 8, FA: 5, TH: 90, SH: 180 } },
  },
  {
    id: 'lateralRaise', group: 'shoulders', views: ['front'], driver: { m: 'armRaise', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'raiseHeight', m: 'armRaise', at: 'peak', band: [[75, 100], [62, 112]], unit: '°' },
      { id: 'elbowSoft', m: 'elbow', at: 'rep', agg: 'min', lim: [140, 120], unit: '°' },
      { id: 'symmetry', m: 'symRaise', at: 'rep', agg: 'max', lim: [8, 15], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [4, 8], unit: '°' },
      { id: 'hipsStill', m: 'hipDrop', at: 'rep', agg: 'max', lim: [2.5, 5], unit: 'cm' },
      TEMPO,
    ],
    demo: { view: 'front', props: ['dumbbell'], A: { UA: 12, FA: 14 }, B: { UA: 86, FA: 92 } },
  },
  {
    id: 'machineLateralRaise', group: 'shoulders', views: ['front'], driver: { m: 'armRaise', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'raiseHeight', m: 'armRaise', at: 'peak', band: [[75, 100], [62, 112]], unit: '°' },
      { id: 'symmetry', m: 'symRaise', at: 'rep', agg: 'max', lim: [8, 15], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [4, 8], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'front', seat: true, props: ['pads'], A: { UA: 18, FA: 40 }, B: { UA: 85, FA: 100 } },
  },
  {
    id: 'frontRaise', group: 'shoulders', views: ['side'], driver: { m: 'armRaise', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'raiseHeight', m: 'armRaise', at: 'peak', band: [[75, 100], [62, 112]], unit: '°' },
      { id: 'elbowSoft', m: 'elbow', at: 'rep', agg: 'min', lim: [145, 125], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      { id: 'kneesStraight', m: 'knee', at: 'rep', agg: 'min', lim: [160, 150], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'ankle', props: ['dumbbell'], A: { ...STAND, UA: 172, FA: 170 }, B: { ...STAND, UA: 92, FA: 88 } },
  },
  {
    id: 'reversePecDeck', group: 'shoulders', views: ['front'], driver: { m: 'handsGap', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'fullRange', m: 'handsGap', at: 'peak', lim: [2.6, 2.1], unit: '×' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [5, 9], unit: 'cm' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [4, 8], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'front', seat: true, back: true, props: ['handles'], A: { fly: 14 }, B: { fly: 70 } },
  },
  {
    id: 'uprightRow', group: 'shoulders', views: ['front'], driver: { m: 'h', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'elbowHeight', m: 'elbowDrop', at: 'peak', band: [[-0.12, 0.15], [-0.3, 0.35]], unit: '×' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [4, 8], unit: 'cm' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [4, 8], unit: '°' },
      { id: 'hipsStill', m: 'hipDrop', at: 'rep', agg: 'max', lim: [2.5, 5], unit: 'cm' },
      TEMPO,
    ],
    demo: { view: 'front', props: ['dumbbell'], A: { UA: 8, FA: -4 }, B: { UA: 82, FA: -40 } },
  },

  // ---------------- Chest ----------------
  {
    id: 'inclineBench', group: 'chest', views: ['side'], driver: { m: 'h', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'depthChest', m: 'elbow', at: 'start', lim: [95, 110], unit: '°' },
      { id: 'forearmVertical', m: 'forearm', at: 'start', abs: true, lim: [12, 22], unit: '°' },
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [160, 145], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', props: ['barbell', 'inclineBench'], A: { T: -55, UA: 175, FA: 8, TH: 75, SH: 175 }, B: { T: -55, UA: 8, FA: 6, TH: 75, SH: 175 } },
  },
  {
    id: 'dbBench', group: 'chest', views: ['side'], driver: { m: 'h', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'depthChest', m: 'elbow', at: 'start', lim: [95, 110], unit: '°' },
      { id: 'forearmVertical', m: 'forearm', at: 'start', abs: true, lim: [12, 22], unit: '°' },
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [160, 145], unit: '°' },
      { id: 'hipsStill', m: 'hip', at: 'rep', agg: 'range', lim: [8, 15], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', rootPos: [118, 128], props: ['dumbbell', 'flatBench'], A: { T: -90, UA: 185, FA: 4, TH: 100, SH: 180 }, B: { T: -90, UA: 2, FA: 2, TH: 100, SH: 180 } },
  },
  {
    id: 'machineChestPress', group: 'chest', views: ['side'], driver: { m: 'elbow', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'fullStretch', m: 'elbow', at: 'start', lim: [95, 110], unit: '°' },
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [155, 140], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', seat: true, props: ['handles', 'bench', 'backrest'], A: { T: -5, UA: 255, FA: 90, TH: 90, SH: 180 }, B: { T: -5, UA: 92, FA: 90, TH: 90, SH: 180 } },
  },
  {
    id: 'inclineFly', group: 'chest', views: ['side'], driver: { m: 'h', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'stretch', m: 'h', at: 'start', lim: [12, 22], unit: 'cm' },
      { id: 'armVertical', m: 'armTop', at: 'peak', abs: true, lim: [20, 35], unit: '°' },
      { id: 'elbowSoft', m: 'elbow', at: 'rep', agg: 'min', lim: [130, 110], unit: '°' },
      { id: 'elbowFixed', m: 'elbow', at: 'rep', agg: 'range', lim: [20, 35], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', props: ['dumbbell', 'inclineBench'], A: { T: -55, UA: 165, FA: 140, TH: 75, SH: 175 }, B: { T: -55, UA: 8, FA: 0, TH: 75, SH: 175 } },
  },
  {
    id: 'pecDeck', group: 'chest', views: ['front'], driver: { m: 'handsGap', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'squeeze', m: 'handsGap', at: 'peak', lim: [0.8, 1.3], unit: '×' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [5, 9], unit: 'cm' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [4, 8], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'front', seat: true, props: ['handles'], A: { fly: 72 }, B: { fly: 10 } },
  },
  {
    id: 'pullover', group: 'chest', views: ['side'], driver: { m: 'shoulder', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'stretch', m: 'shoulder', at: 'start', lim: [150, 130], unit: '°' },
      { id: 'armVertical', m: 'armTop', at: 'peak', abs: true, lim: [20, 35], unit: '°' },
      { id: 'elbowFixed', m: 'elbow', at: 'rep', agg: 'range', lim: [15, 30], unit: '°' },
      { id: 'hipsStill', m: 'hip', at: 'rep', agg: 'range', lim: [8, 15], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', rootPos: [118, 128], props: ['dumbbell', 'flatBench'], A: { T: -90, UA: 262, FA: 268, TH: 100, SH: 180 }, B: { T: -90, UA: 362, FA: 364, TH: 100, SH: 180 } },
  },

  // ---------------- Back ----------------
  {
    id: 'assistedPullup', group: 'back', views: ['side', 'front'], driver: { m: 'h', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'pullHeight', m: 'h', at: 'peak', lim: [20, 30], unit: 'cm' },
      { id: 'deadHang', m: 'elbow', at: 'start', lim: [150, 135], unit: '°' },
      { id: 'legsStill', m: 'hip', at: 'rep', agg: 'range', lim: [15, 30], unit: '°', view: 'side' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [5, 9], unit: 'cm', view: 'front' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'wrist', rootPos: [100, 36], shrink: 0.9, props: ['pullBar', 'kneePad'], A: { T: 0, UA: 2, FA: 2, TH: 175, SH: 265 }, B: { T: 8, UA: 160, FA: 12, TH: 170, SH: 260 } },
  },
  {
    id: 'tbarRow', group: 'back', views: ['side'], driver: { m: 'elbow', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'torsoHinge', m: 'torso', at: 'rep', agg: 'absmax', band: [[25, 65], [15, 75]], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [8, 15], unit: '°' },
      { id: 'kneesSoft', m: 'knee', at: 'rep', agg: 'min', band: [[125, 178], [105, 180]], unit: '°' },
      { id: 'fullRange', m: 'elbow', at: 'peak', lim: [95, 115], unit: '°' },
      TEMPO_FAST,
    ],
    demo: { view: 'side', root: 'ankle', props: ['barbell'], A: { T: 48, UA: 180, FA: 180, TH: 160, SH: 192 }, B: { T: 45, UA: 270, FA: 182, TH: 160, SH: 192 } },
  },
  {
    id: 'latPulldown', group: 'back', views: ['front', 'side'], driver: { m: 'h', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'pullHeight', m: 'h', at: 'peak', lim: [15, 25], unit: 'cm' },
      { id: 'deadHang', m: 'elbow', at: 'start', lim: [150, 135], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [10, 18], unit: '°' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [5, 9], unit: 'cm', view: 'front' },
      TEMPO,
    ],
    demo: { view: 'front', seat: true, props: ['cableBar'], A: { UA: 165, FA: 172 }, B: { UA: 62, FA: 160 } },
  },
  {
    id: 'dbRow', group: 'back', views: ['side'], driver: { m: 'elbow', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'torsoFlat', m: 'torso', at: 'rep', agg: 'absmax', band: [[60, 100], [45, 110]], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [8, 15], unit: '°' },
      { id: 'fullRange', m: 'elbow', at: 'peak', lim: [95, 115], unit: '°' },
      TEMPO_FAST,
    ],
    demo: { view: 'side', root: 'ankle', props: ['dumbbell', 'lowBench'], farArm: { UA: 172, FA: 184 }, A: { T: 78, UA: 180, FA: 180, TH: 165, SH: 190 }, B: { T: 76, UA: 268, FA: 180, TH: 165, SH: 190 } },
  },
  {
    id: 'reverseGripPulldown', group: 'back', views: ['front', 'side'], driver: { m: 'h', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'pullHeight', m: 'h', at: 'peak', lim: [15, 25], unit: 'cm' },
      { id: 'deadHang', m: 'elbow', at: 'start', lim: [150, 135], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [10, 18], unit: '°' },
      { id: 'level', m: 'level', at: 'rep', agg: 'max', lim: [5, 9], unit: 'cm', view: 'front' },
      TEMPO,
    ],
    demo: { view: 'front', seat: true, props: ['cableBar'], A: { UA: 170, FA: 176 }, B: { UA: 30, FA: 172 } },
  },
  {
    id: 'seatedRow', group: 'back', views: ['side'], driver: { m: 'elbow', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'fullRange', m: 'elbow', at: 'peak', lim: [95, 115], unit: '°' },
      { id: 'fullStretch', m: 'elbow', at: 'start', lim: [150, 135], unit: '°' },
      { id: 'torsoUpright', m: 'torso', at: 'peak', abs: true, lim: [15, 25], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [12, 20], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', rootPos: [70, 150], props: ['cable', 'floorSeat'], A: { T: 10, UA: 92, FA: 92, TH: 82, SH: 112 }, B: { T: 0, UA: 245, FA: 92, TH: 82, SH: 112 } },
  },

  // ---------------- Legs & glutes ----------------
  {
    id: 'smithSquat', group: 'legs', views: ['side'], driver: { m: 'knee', sign: -1 }, ecc: 'toPeak',
    checks: [
      { id: 'squatDepth', m: 'knee', at: 'peak', lim: [100, 115], unit: '°' },
      { id: 'torsoLean', m: 'torso', at: 'peak', abs: true, lim: [40, 55], unit: '°' },
      { id: 'standTall', m: 'knee', at: 'start', lim: [160, 150], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'ankle', props: ['barOnBack', 'smith'], A: { ...STAND, UA: 215, FA: 25 }, B: { T: 32, UA: 240, FA: 50, TH: 98, SH: 208 } },
  },
  {
    id: 'rdl', group: 'legs', views: ['side'], driver: { m: 'hip', sign: -1 }, ecc: 'toPeak',
    checks: [
      { id: 'hingeDepth', m: 'hip', at: 'peak', lim: [115, 135], unit: '°' },
      { id: 'kneesSoft', m: 'knee', at: 'rep', agg: 'min', band: [[140, 178], [120, 180]], unit: '°' },
      { id: 'barClose', m: 'wristLegCm', at: 'peak', abs: true, lim: [12, 20], unit: 'cm' },
      { id: 'hipLockout', m: 'hip', at: 'start', lim: [160, 150], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'ankle', props: ['dumbbell'], A: { ...STAND }, B: { T: 72, UA: 200, FA: 200, TH: 155, SH: 190 } },
  },
  {
    id: 'hipThrust', group: 'legs', views: ['side'], driver: { m: 'hip', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'hipLockout', m: 'hip', at: 'peak', lim: [160, 145], unit: '°' },
      { id: 'shinVertical', m: 'shin', at: 'peak', abs: true, lim: [12, 22], unit: '°' },
      { id: 'fullRange', m: 'hip', at: 'start', lim: [125, 140], unit: '°' },
      TEMPO_FAST,
    ],
    demo: { view: 'side', root: 'ankle', rootPos: [150, 188], props: ['barbell', 'thrustBench'], A: { T: 300, UA: 120, FA: 60, TH: 48, SH: 165 }, B: { T: 272, UA: 180, FA: 90, TH: 88, SH: 178 } },
  },
  {
    id: 'legPress', group: 'legs', views: ['side'], driver: { m: 'knee', sign: -1 }, ecc: 'toPeak',
    checks: [
      { id: 'squatDepth', m: 'knee', at: 'peak', lim: [95, 110], unit: '°' },
      { id: 'noKneeLock', m: 'knee', at: 'rep', agg: 'max', lim: [174, 179], unit: '°' },
      { id: 'hipsDown', m: 'hip', at: 'peak', lim: [55, 45], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', rootPos: [70, 150], props: ['legPress'], A: { T: 300, UA: 160, FA: 130, TH: 46, SH: 58 }, B: { T: 300, UA: 160, FA: 130, TH: 14, SH: 120 } },
  },
  {
    id: 'hipAbduction', group: 'legs', views: ['front'], driver: { m: 'kneeGap', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'fullRange', m: 'kneeGap', at: 'peak', lim: [2.2, 1.7], unit: '×' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'front', seat: true, props: ['pads'], A: { UA: 20, FA: 0, knees: 1.0 }, B: { UA: 20, FA: 0, knees: 2.6 } },
  },
  {
    id: 'legCurl', group: 'legs', views: ['side'], driver: { m: 'knee', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'curlRange', m: 'knee', at: 'peak', lim: [75, 95], unit: '°' },
      { id: 'fullStretch', m: 'knee', at: 'start', lim: [155, 140], unit: '°' },
      { id: 'hipsStill', m: 'hip', at: 'rep', agg: 'range', lim: [10, 20], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', rootPos: [100, 128], face: -1, props: ['flatBench'], A: { T: 270, UA: 180, FA: 270, TH: 92, SH: 92 }, B: { T: 270, UA: 180, FA: 270, TH: 92, SH: -25 } },
  },

  // ---------------- Arms ----------------
  {
    id: 'barbellCurl', group: 'arms', views: ['side'], driver: { m: 'elbow', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'curlRange', m: 'elbow', at: 'peak', lim: [65, 80], unit: '°' },
      { id: 'fullStretch', m: 'elbow', at: 'start', lim: [150, 135], unit: '°' },
      { id: 'elbowsAtSides', m: 'upperArm', at: 'rep', agg: 'range', lim: [15, 25], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'ankle', props: ['barbell'], A: { ...STAND, UA: 178, FA: 172 }, B: { ...STAND, UA: 172, FA: 22 } },
  },
  {
    id: 'preacherCurl', group: 'arms', views: ['side'], driver: { m: 'elbow', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'curlRange', m: 'elbow', at: 'peak', lim: [65, 80], unit: '°' },
      { id: 'fullStretch', m: 'elbow', at: 'start', lim: [145, 130], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [6, 12], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', seat: true, props: ['barbell', 'bench', 'preacherPad'], A: { T: 12, UA: 140, FA: 150, TH: 90, SH: 180 }, B: { T: 12, UA: 140, FA: 15, TH: 90, SH: 180 } },
  },
  {
    id: 'hammerCurl', group: 'arms', views: ['side', 'front'], driver: { m: 'elbow', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'curlRange', m: 'elbow', at: 'peak', lim: [65, 80], unit: '°' },
      { id: 'fullStretch', m: 'elbow', at: 'start', lim: [150, 135], unit: '°' },
      { id: 'elbowsAtSides', m: 'upperArm', at: 'rep', agg: 'range', lim: [15, 25], unit: '°', view: 'side' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [5, 10], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'ankle', props: ['dumbbell'], A: { ...STAND, UA: 178, FA: 174 }, B: { ...STAND, UA: 172, FA: 18 } },
  },
  {
    id: 'skullCrusher', group: 'arms', views: ['side'], driver: { m: 'elbow', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [155, 140], unit: '°' },
      { id: 'fullStretch', m: 'elbow', at: 'start', lim: [95, 110], unit: '°' },
      { id: 'upperArmStill', m: 'upperArm', at: 'rep', agg: 'range', lim: [12, 22], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', rootPos: [118, 128], props: ['dumbbell', 'flatBench'], A: { T: -90, UA: 345, FA: 245, TH: 100, SH: 180 }, B: { T: -90, UA: 345, FA: 348, TH: 100, SH: 180 } },
  },
  {
    id: 'pushdown', group: 'arms', views: ['side'], driver: { m: 'elbow', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [160, 145], unit: '°' },
      { id: 'fullStretch', m: 'elbow', at: 'start', lim: [95, 110], unit: '°' },
      { id: 'elbowsAtSides', m: 'upperArm', at: 'rep', agg: 'range', lim: [12, 22], unit: '°' },
      { id: 'torsoStill', m: 'torso', at: 'rep', agg: 'range', lim: [6, 12], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'ankle', props: ['cableHigh'], A: { ...STAND, T: 10, UA: 172, FA: 55 }, B: { ...STAND, T: 10, UA: 172, FA: 178 } },
  },
  {
    id: 'benchDip', group: 'arms', views: ['side'], driver: { m: 'elbow', sign: 1 }, ecc: 'fromPeak',
    checks: [
      { id: 'lockout', m: 'elbow', at: 'rep', agg: 'max', lim: [155, 140], unit: '°' },
      { id: 'dipDepth', m: 'elbow', at: 'start', lim: [100, 115], unit: '°' },
      { id: 'torsoUpright', m: 'torso', at: 'rep', agg: 'absmax', lim: [20, 30], unit: '°' },
      TEMPO_FAST,
    ],
    demo: { view: 'side', root: 'wrist', rootPos: [62, 118], props: ['dipBench'], A: { T: 6, UA: 240, FA: 150, TH: 82, SH: 165 }, B: { T: 0, UA: 182, FA: 178, TH: 82, SH: 165 } },
  },

  // ---------------- Abs ----------------
  {
    id: 'plank', group: 'abs', views: ['side'], hold: true,
    checks: [
      { id: 'bodyLine', m: 'bodyLine', at: 'all', lim: [165, 155], unit: '°' },
      { id: 'elbowsUnder', m: 'upperArm', at: 'all', abs: true, lim: [15, 25], unit: '°' },
    ],
    demo: { view: 'side', root: 'hip', rootPos: [100, 152], hold: true, face: -1, props: ['floor'], A: { T: 282, UA: 180, FA: 270, TH: 99, SH: 99 }, B: { T: 280, UA: 180, FA: 270, TH: 100, SH: 100 } },
  },
  {
    id: 'sidePlank', group: 'abs', views: ['front'], hold: true,
    checks: [
      { id: 'bodyLine', m: 'bodyLine', at: 'all', lim: [165, 155], unit: '°' },
    ],
    demo: { view: 'side', root: 'hip', rootPos: [100, 140], hold: true, face: -1, props: ['floor'], A: { T: 290, UA: 180, FA: 270, TH: 110, SH: 110 }, B: { T: 288, UA: 180, FA: 270, TH: 111, SH: 111 } },
  },
  {
    id: 'crunch', group: 'abs', views: ['side'], driver: { m: 'hip', sign: -1 }, ecc: 'fromPeak', minRange: 12,
    checks: [
      { id: 'crunchRange', m: 'hip', at: 'rep', agg: 'range', lim: [20, 12], unit: '°' },
      { id: 'feetStill', m: 'knee', at: 'rep', agg: 'range', lim: [10, 20], unit: '°' },
      TEMPO_FAST,
    ],
    demo: { view: 'side', root: 'hip', rootPos: [110, 168], props: ['floor'], A: { T: 270, UA: 315, FA: 135, TH: 45, SH: 150 }, B: { T: 302, UA: 345, FA: 165, TH: 45, SH: 150 } },
  },
  {
    id: 'russianTwist', group: 'abs', views: ['front'], driver: { m: 'twist', sign: 1 }, ecc: 'fromPeak', minRange: 0.5,
    checks: [
      { id: 'twistRange', m: 'twist', at: 'rep', agg: 'range', lim: [1.2, 0.8], unit: '×' },
      { id: 'twistEven', m: 'twistBalance', at: 'rep', agg: 'max', lim: [0.3, 0.5], unit: '×' },
    ],
    demo: { view: 'front', seat: true, twist: true, props: ['ball'], A: { twist: -1 }, B: { twist: 1 } },
  },
  {
    id: 'cableCrunch', group: 'abs', views: ['side'], driver: { m: 'hip', sign: -1 }, ecc: 'fromPeak', minRange: 15,
    checks: [
      { id: 'crunchRange', m: 'hip', at: 'rep', agg: 'range', lim: [35, 20], unit: '°' },
      { id: 'hipsStill', m: 'knee', at: 'rep', agg: 'range', lim: [12, 22], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'hip', rootPos: [95, 141], props: ['cableHigh', 'floor'], A: { T: 15, UA: 20, FA: 170, TH: 180, SH: 270 }, B: { T: 76, UA: 72, FA: 228, TH: 178, SH: 270 } },
  },
  {
    id: 'hangingLegRaise', group: 'abs', views: ['side'], driver: { m: 'hip', sign: -1 }, ecc: 'fromPeak',
    checks: [
      { id: 'legHeight', m: 'hip', at: 'peak', lim: [100, 120], unit: '°' },
      { id: 'noSwing', m: 'torso', at: 'rep', agg: 'range', lim: [12, 22], unit: '°' },
      { id: 'fullStretch', m: 'hip', at: 'start', lim: [155, 140], unit: '°' },
      TEMPO,
    ],
    demo: { view: 'side', root: 'wrist', rootPos: [90, 24], shrink: 0.88, props: ['pullBar'], A: { T: 0, UA: 2, FA: 2, TH: 178, SH: 180 }, B: { T: -6, UA: 4, FA: 2, TH: 82, SH: 165 } },
  },
];

// Exercises that show the optional Height field (James's list). Only these can show
// distance, speed and power; the rest are scored on angles alone.
const USES_HEIGHT = new Set(['dbPressStanding', 'lateralRaise', 'frontRaise', 'uprightRow', 'assistedPullup', 'smithSquat',
  'rdl', 'hipAbduction', 'hipThrust', 'legPress', 'legCurl', 'barbellCurl', 'pushdown', 'plank', 'sidePlank', 'crunch',
  'cableCrunch', 'hangingLegRaise']);
for (const e of EXERCISES) e.usesHeight = USES_HEIGHT.has(e.id);

export const byId = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
