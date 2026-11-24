export const EQUIPMENT_MAP: Record<string, string> = {
  'Kursi / bangku': 'chair',
  'Pull-up bar': 'pull_up_bar',
  'Matras': 'exercise_mat',
  'Matras latihan': 'exercise_mat',
  'Tanpa alat': 'none',
  chair: 'chair',
  pull_up_bar: 'pull_up_bar',
  exercise_mat: 'exercise_mat',
  none: 'none',
};

export function normalizeEquipment(raw: string[] = []): string[] {
  const mapped = Array.from(
    new Set(
      raw
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => EQUIPMENT_MAP[item] || item)
    )
  );
  return mapped.filter((item) => item !== 'none');
}
