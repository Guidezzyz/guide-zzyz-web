export function gradeFromEnrollmentYear(
  enrollmentYear: number | null | undefined,
  now = new Date(),
): string {
  if (!enrollmentYear) return '';

  // 新学年按 9 月 1 日切换：2024 级在 2026 年 9 月起显示为高三。
  const academicYear = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  const year = academicYear - enrollmentYear + 1;
  if (year <= 0) return '未入学';
  if (year === 1) return '高一';
  if (year === 2) return '高二';
  if (year === 3) return '高三';
  return '已毕业';
}
