// Design tokens.
//
// Idea: the app is a logbook you use between sets, with chalk on your hands.
// The surface is quiet (cool chalk white, iron-black ink). The only colour in
// the interface comes from competition plate colours, and they always carry
// meaning: every training plan gets a plate colour, and logged sets are filled
// with it.

export const palette = {
  chalk: '#ECEEEB', // app background, cool chalk white
  paper: '#FFFFFF', // raised surfaces: lists, inputs, sheets
  iron: '#1D2327', // text and primary actions
  slate: '#5B656C', // secondary text
  rule: '#D3D7D2', // hairlines and outlines
  ruleStrong: '#B7BDB8',
  danger: '#B3261E',
  ok: '#2E7D4F',
  okSoft: '#E1F0E6',

  // Records are gold: the yellow plate, used only where something beat
  // everything before it.
  record: '#EDB10A',
  recordInk: '#1D2327',
  recordSoft: '#FCF1CF',

  // Kept for older imports.
  background: '#ECEEEB',
  card: '#FFFFFF',
  text: '#1D2327',
  muted: '#5B656C',
  border: '#D3D7D2',
  primary: '#1D2327',
  success: '#2E7D4F',
};

// Plate colours (25 / 20 / 15 / 10 kg). Order matters: it is the cycle used
// to colour plans.
export const plates = [
  { name: 'Rot', color: '#C9252C', ink: '#FFFFFF' },
  { name: 'Blau', color: '#1C5BA8', ink: '#FFFFFF' },
  { name: 'Gelb', color: '#EDB10A', ink: '#1D2327' },
  { name: 'Grün', color: '#23845A', ink: '#FFFFFF' },
];

export const plateFor = (index = 0) => plates[Math.abs(index) % plates.length];

// Plate for a plan. Screens pass the plan's position in the list as
// `plateIndex`, so the first four plans always get four different colours.
// Without it, fall back to a stable hash of the id.
export const plateForPlan = (plateIndex, id) =>
  Number.isInteger(plateIndex) ? plateFor(plateIndex) : plateForId(id);

export const plateForId = (id) => {
  const str = String(id ?? '');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return plateFor(hash);
};

export const fonts = {
  body: 'Barlow_400Regular',
  bodyMedium: 'Barlow_500Medium',
  bodyBold: 'Barlow_600SemiBold',
  display: 'BarlowCondensed_600SemiBold',
  displayBold: 'BarlowCondensed_700Bold',
};

export const spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 24,
  xl: 36,
};

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
};

// Scale: 14 / 16 / 18 / 24 / 30 / 40.
export const typography = {
  display: { fontFamily: fonts.displayBold, fontSize: 40, lineHeight: 42, color: palette.iron, letterSpacing: -0.5 },
  title: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 34, color: palette.iron },
  heading: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28, color: palette.iron },
  subtitle: { fontFamily: fonts.bodyBold, fontSize: 18, lineHeight: 24, color: palette.iron },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24, color: palette.iron },
  muted: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: palette.slate },
  number: { fontFamily: fonts.displayBold, fontSize: 24, lineHeight: 28, color: palette.iron },
};
