import { invalidNumber, numberText, numberValue, rangeMessage } from "../../src/journal/numbers";
import { scheduleText } from "../../src/journal/schedule";
import { openedPeriod, periodText } from "../../src/journal/weekly";
import { changeLabel, chartModel, headLabel, withUnit } from "../../src/progress/chart";
import { calendar } from "../journalFixtures";

it.each([
  ["6.200", true, 6200], ["12.000", true, 12000], ["6200", true, 6200], ["7,5", false, 7.5], ["7.5", false, 7.5], ["", false, null],
])("đọc số %s (số nguyên: %s)", (raw, integer, expected) => {
  expect(numberValue(raw, integer)).toBe(expected);
});

it("số lẻ hiện dấu phẩy và giới hạn nói bằng tiếng Việt", () => {
  const steps = { label: "Số bước", min: 0, max: 200000, integer: true };
  expect(numberText(63.5)).toBe("63,5");
  expect(numberText(null)).toBe("");
  expect(invalidNumber("200.001", steps)).toBe(true);
  expect(invalidNumber("6.200", steps)).toBe(false);
  expect(invalidNumber("abc", steps)).toBe(true);
  expect(rangeMessage(steps)).toBe("Nhập số nguyên từ 0 đến 200.000.");
});

it.each([
  [[0, 1, 2, 3, 4, 5, 6], "Mỗi ngày"], [[4, 0, 1, 2, 3], "Thứ 2 tới thứ 6"], [[0, 2, 4], "Thứ 2, thứ 4, thứ 6"], [[5, 6], "Thứ 7, chủ nhật"], [[], ""],
])("lịch thói quen %j", (days, expected) => {
  expect(scheduleText(days)).toBe(expected);
});

it("tên kỳ gọn trong tháng, ghi đủ khi qua tháng, và mở đúng kỳ", () => {
  const [first, second] = calendar.periods;
  if (!first || !second) throw new Error("Thiếu kỳ mẫu");
  expect(periodText(first)).toBe("1 đến 13 tháng 12");
  expect(periodText({ ...first, rangeStartDateKey: "2026-11-30", endDateKey: "2026-12-06" })).toBe("30 tháng 11 đến 6 tháng 12");
  const options = { dateKey: second.startDateKey, today: calendar.today, direct: false };
  expect(openedPeriod(calendar.periods, options).period).toBe(second);
  expect(openedPeriod(calendar.periods, { ...options, chosen: first.startDateKey }).period).toBe(first);
});

it("vạch chia tròn số, thay đổi có chữ tăng hoặc giảm", () => {
  const chart = chartModel([{ dateKey: "2026-11-23", value: 66.4 }, { dateKey: "2026-12-22", value: 64 }], 300);
  expect(chart?.ticks).toEqual([64, 65, 66]);
  expect(chartModel([{ dateKey: "2026-12-22", value: null }], 300)).toBeNull();
  expect(changeLabel(-2.4, "kg")).toBe("Giảm 2,4 kg");
  expect(changeLabel(2, "%")).toBe("Tăng 2 điểm");
  expect(changeLabel(0, "cm")).toBe("Không đổi");
  expect(headLabel(64, "kg")).toBe("64,0");
  expect(withUnit(25.4, "%")).toBe("25,4%");
  expect(withUnit(0.81, "")).toBe("0,81");
});
