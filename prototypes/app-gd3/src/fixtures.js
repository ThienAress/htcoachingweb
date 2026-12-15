import { copy, detailCopy, historyCopy, sampleNote } from "./copy.js";

export const photos = ["com-ga-rau", "bun-bo", "yen-mach", "salad-trung"];
export const photoUrl = index => `./assets/food/${photos[index]}.svg`;
export const lunch = { meal: 1, time: "12:30", photo: 0, note: sampleNote };
export const breakfast = { meal: 0, time: "07:15", photo: 2, note: "" };
export const snack = { meal: 3, time: "15:40", photo: 3, note: "" };
export const dinner = { meal: 2, time: "19:05", photo: 1, note: "" };

// A07 shows lunch before the coach responds. The push notification opens the later review.
export const mealDetails = {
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
