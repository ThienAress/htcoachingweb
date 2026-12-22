import { copy, detailCopy, historyCopy, sampleNote, webCopy } from "./copy.js";

export const photos = ["com-ga-rau", "bun-bo", "yen-mach", "salad-trung"];
export const photoUrl = index => `./assets/food/${photos[index]}.svg`;
export const lunch = { meal: 1, time: "12:30", photo: 0, note: sampleNote };
export const breakfast = { meal: 0, time: "07:15", photo: 2, note: "" };
export const snack = { meal: 3, time: "15:40", photo: 3, note: "" };
export const dinner = { meal: 2, time: "19:05", photo: 1, note: "" };

export function createFeed() {
  const [lan, huy, vy, bao] = webCopy.clients;
  return [
    // The board counts the space before the next quick phrase (68/500).
    { ...lunch, id: "lan", client: lan, draft: detailCopy.lunch + " " },
    { ...lunch, id: "huy", client: huy, time: "12:10", photo: 1, note: webCopy.noodles },
    { ...breakfast, id: "bao", client: bao, time: "07:40" },
    { ...breakfast, id: "vy", client: vy, photo: 3, note: webCopy.morning, reviewed: true,
      comment: copy.comment, reviewedAt: detailCopy.reviewedAt(copy.today, "09:10") },
    { ...mealDetails.dinner, id: "lan-dinner", client: lan, yesterday: true, reviewed: true },
    { ...mealDetails.snack, id: "lan-snack", client: lan, yesterday: true, reviewed: true },
    { ...lunch, id: "vy-lunch", client: vy, time: "12:20", note: webCopy.office, yesterday: true,
      reviewed: true, comment: detailCopy.lunch, reviewedAt: detailCopy.reviewedAt(copy.yesterday, "13:05") },
    { ...breakfast, id: "huy-breakfast", client: huy, time: "06:50", note: webCopy.oats, yesterday: true,
      reviewed: true, comment: detailCopy.saturday, reviewedAt: detailCopy.reviewedAt(copy.yesterday, "08:30") },
  ];
}

// A07 shows lunch before the coach responds. The push notification opens the later review.
export const mealDetails = {
  novemberLunch: {
    ...lunch, dateOnly: "28/11", comment: detailCopy.saturday, reviewedAt: "28/11",
  },
  novemberDinner: {
    ...dinner, dateOnly: "27/11", comment: copy.dinnerNote, reviewedAt: "27/11",
  },
  lunch,
  reviewedLunch: {
    ...lunch, comment: detailCopy.lunch, reviewedAt: detailCopy.reviewedAt(copy.today, "14:05"),
  },
  breakfast: {
    ...breakfast, comment: copy.comment, reviewedAt: detailCopy.reviewedAt(copy.today, copy.morning),
  },
  dinner: {
    ...dinner, date: historyCopy.sundayDate, comment: detailCopy.dinner,
    reviewedAt: detailCopy.reviewedAt(copy.yesterday, "20:30"),
  },
  snack: {
    ...snack, date: historyCopy.sundayDate, note: detailCopy.snackNote,
    comment: detailCopy.snack, reviewedAt: detailCopy.reviewedAt(copy.yesterday, "16:10"),
  },
  saturday: {
    ...lunch, date: historyCopy.saturdayDate, time: "12:10", note: "",
    comment: detailCopy.saturday, reviewedAt: historyCopy.saturdayDate,
  },
};
