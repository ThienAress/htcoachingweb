import { sampleNote } from "./copy.js";

export const photos = ["com-ga-rau", "bun-bo", "yen-mach", "salad-trung"];
export const photoUrl = index => `./assets/food/${photos[index]}.svg`;
export const lunch = { meal: 1, time: "12:30", photo: 0, note: sampleNote };
export const breakfast = { meal: 0, time: "07:15", photo: 2, note: "" };
export const snack = { meal: 3, time: "15:40", photo: 3, note: "" };
export const dinner = { meal: 2, time: "19:05", photo: 1, note: "" };
