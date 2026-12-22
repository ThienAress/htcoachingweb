// Các trang web dùng cả status và headers của Axios cùng với dữ liệu đã kiểm tra.
export const validateResponse = (schema) => (response) => {
  schema.parse(response.data);
  return response;
};
