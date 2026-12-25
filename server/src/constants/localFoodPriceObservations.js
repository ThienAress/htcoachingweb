export const LOCAL_FOOD_PRICE_OBSERVED_AT = "2026-08-11T00:00:00.000Z";
// Ba món dùng cho nghiệm thu HT Assistant trên staging, xem lại trang bán ngày 2026-12-25.
export const STAGING_ACCEPTANCE_PRICE_OBSERVED_AT = "2026-12-25T00:00:00.000Z";

export const LOCAL_FOOD_PRICE_OBSERVATIONS = Object.freeze([
  {
    foodLabel: "Ức gà",
    sourceKey: "bach_hoa_xanh",
    packGrams: 500,
    regularPriceVnd: 55_800,
    promotionalPriceVnd: null,
    sourceUrl:
      "https://www.bachhoaxanh.com/thit-ga/uc-ga-tuoi-phi-le-khay-500g",
    observedAt: STAGING_ACCEPTANCE_PRICE_OBSERVED_AT,
  },
  {
    foodLabel: "Khoai tây",
    sourceKey: "bach_hoa_xanh",
    packGrams: 300,
    regularPriceVnd: 9_540,
    promotionalPriceVnd: null,
    sourceUrl: "https://www.bachhoaxanh.com/cu/khoai-tay-500g",
    observedAt: STAGING_ACCEPTANCE_PRICE_OBSERVED_AT,
  },
  {
    foodLabel: "Đậu phụ",
    sourceKey: "bach_hoa_xanh",
    packGrams: 280,
    regularPriceVnd: 13_500,
    promotionalPriceVnd: null,
    sourceUrl:
      "https://www.bachhoaxanh.com/dau-hu-dau-hu-trung/dau-hu-ta-vi-nguyen-hop-280g/",
    observedAt: LOCAL_FOOD_PRICE_OBSERVED_AT,
  },
  {
    foodLabel: "Cá hồi",
    sourceKey: "bach_hoa_xanh",
    packGrams: 300,
    regularPriceVnd: 189_000,
    promotionalPriceVnd: 151_200,
    sourceUrl:
      "https://www.bachhoaxanh.com/ca-tom-muc-ech/ca-hoi-tuoi-phi-le-1kg",
    observedAt: LOCAL_FOOD_PRICE_OBSERVED_AT,
  },
  {
    foodLabel: "Bún",
    sourceKey: "bach_hoa_xanh",
    packGrams: 500,
    regularPriceVnd: 9_500,
    promotionalPriceVnd: null,
    sourceUrl:
      "https://www.bachhoaxanh.com/bun-kho/bun-tuoi-bach-hoa-xanh-goi-500g",
    observedAt: LOCAL_FOOD_PRICE_OBSERVED_AT,
  },
  {
    foodLabel: "Bơ đậu phộng",
    sourceKey: "bach_hoa_xanh",
    packGrams: 170,
    regularPriceVnd: 39_000,
    promotionalPriceVnd: null,
    sourceUrl:
      "https://www.bachhoaxanh.com/bo/bo-dau-phong-min-golden-farm-hu-170g",
    observedAt: LOCAL_FOOD_PRICE_OBSERVED_AT,
  },
  {
    foodLabel: "Hạt điều",
    sourceKey: "bach_hoa_xanh",
    packGrams: 160,
    regularPriceVnd: 102_000,
    promotionalPriceVnd: 72_000,
    sourceUrl:
      "https://www.bachhoaxanh.com/cac-loai-hat/hat-dieu-vo-lua-ba-tu-binh-phuoc-hop-160g",
    observedAt: LOCAL_FOOD_PRICE_OBSERVED_AT,
  },
  {
    foodLabel: "Chuối",
    sourceKey: "bach_hoa_xanh",
    packGrams: 500,
    regularPriceVnd: 16_600,
    promotionalPriceVnd: null,
    sourceUrl:
      "https://www.bachhoaxanh.com/trai-cay-tuoi-ngon/chuoi-gia-giong-nam-my",
    observedAt: LOCAL_FOOD_PRICE_OBSERVED_AT,
  },
  {
    foodLabel: "Bơ trái",
    sourceKey: "bach_hoa_xanh",
    packGrams: 500,
    regularPriceVnd: 19_000,
    promotionalPriceVnd: null,
    sourceUrl: "https://www.bachhoaxanh.com/trai-cay-tuoi-ngon/bo-1kg",
    observedAt: STAGING_ACCEPTANCE_PRICE_OBSERVED_AT,
  },
]);
