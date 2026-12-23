/** So tên không phân biệt dấu và hoa thường: "đặng" khớp "Dang". */
export const searchKey = (text: string) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d").trim().replace(/\s+/g, " ");
