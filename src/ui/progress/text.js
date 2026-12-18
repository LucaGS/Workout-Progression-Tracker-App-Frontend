// German wording for progress numbers, shared by all progress screens.
import { formatKg, formatNumber } from '../../utils/dates';

export const kg = (v) => `${formatKg(v)} kg`;

export const repsLabel = (n) => (Number(n) === 1 ? '1 Wdh.' : `${n} Wdh.`);

export const setLabel = (set) =>
  Number(set.weight) > 0 ? `${formatKg(set.weight)} kg × ${set.reps}` : repsLabel(set.reps);

export const recordTitle = (type, kind = 'weighted') => {
  switch (type) {
    case 'weight':
      return 'Schwerstes Gewicht';
    case 'reps':
      return kind === 'weighted' ? 'Wiederholungsrekord' : 'Meiste Wiederholungen';
    case 'e1rm':
      return 'Stärkster Satz';
    case 'volume':
      return kind === 'weighted' ? 'Meistes Volumen' : 'Meiste Wdh. im Training';
    default:
      return 'Rekord';
  }
};

// What the record is, in one short line: "85 kg", "9 Wdh. mit 80 kg" ...
export const recordValue = (record, kind = 'weighted') => {
  switch (record.type) {
    case 'weight':
      return record.reps ? `${kg(record.value)} × ${record.reps}` : kg(record.value);
    case 'reps':
      return Number(record.weight) > 0 ? `${repsLabel(record.value)} mit ${kg(record.weight)}` : repsLabel(record.value);
    case 'e1rm':
      return record.weight ? `${kg(record.weight)} × ${record.reps}` : `≈ ${kg(record.value)}`;
    case 'volume':
      return kind === 'weighted' ? `${formatNumber(record.value)} kg` : repsLabel(record.value);
    default:
      return '';
  }
};

// How much better than before: "+2,5 kg", "+1 Wdh.", "≈ 98 kg Maximum".
export const recordGain = (record, kind = 'weighted') => {
  if (record.previous === null || record.previous === undefined) return null;
  const diff = Math.round((record.value - record.previous) * 10) / 10;
  switch (record.type) {
    case 'weight':
      return `+${kg(diff)} gegenüber vorher`;
    case 'reps':
      return `+${repsLabel(diff)} gegenüber vorher`;
    case 'e1rm':
      return `Geschätztes Maximum ≈ ${kg(record.value)} (+${formatKg(diff)})`;
    case 'volume':
      return kind === 'weighted' ? `+${formatNumber(diff)} kg gegenüber vorher` : `+${repsLabel(diff)} gegenüber vorher`;
    default:
      return null;
  }
};

export const targetLabel = (option) =>
  Number(option.weight) > 0 ? `${formatKg(option.weight)} kg × ${option.reps}` : repsLabel(option.reps);

export const milestoneText = (m) => {
  if (!m) return null;
  if (m.unit === 'reps') {
    return {
      title: `Noch ${repsLabel(m.remaining)} bis ${m.target}`,
      detail: `Dein Bestwert liegt bei ${m.target - m.remaining} Wiederholungen am Stück.`,
    };
  }
  const plates = m.plates
    ? `${m.plates === 1 ? 'Eine' : m.plates === 2 ? 'Zwei' : m.plates === 3 ? 'Drei' : m.plates} blaue 20-kg-Scheibe${m.plates === 1 ? '' : 'n'} pro Seite.`
    : null;
  return {
    title: `Noch ${kg(m.remaining)} bis ${kg(m.target)}`,
    detail: plates || `Nächste Marke nach ${kg(m.previous)}.`,
  };
};

export const weeksLabel = (n) => (n === 1 ? '1 Woche' : `${n} Wochen`);
export const sessionsLabel = (n) => (n === 1 ? '1 Training' : `${n} Trainings`);
export const recordsLabel = (n) => (n === 1 ? '1 Rekord' : `${n} Rekorde`);
