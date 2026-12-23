import { act, render, screen } from "@testing-library/react-native";
import { Avatar } from "../Avatar";

jest.mock("expo-image", () => {
  const { View } = jest.requireActual("react-native");
  return { Image: (props: object) => jest.requireActual("react").createElement(View, { ...props, testID: "photo" }) };
});

it("hiện ảnh, tải lỗi thì về chữ cái đầu và thử lại khi có ảnh mới", async () => {
  const view = await render(<Avatar name="Linh Trần" uri="https://media.invalid/1.jpg" />);
  const photo = () => screen.queryByTestId("photo", { includeHiddenElements: true });
  expect(photo()?.props.source).toEqual({ uri: "https://media.invalid/1.jpg" });
  await act(async () => { photo()?.props.onError(); });
  expect(photo()).toBeNull();
  expect(screen.getByText("LT")).toBeVisible();
  await view.rerender(<Avatar name="Linh Trần" uri="https://media.invalid/2.jpg" />);
  expect(photo()?.props.source).toEqual({ uri: "https://media.invalid/2.jpg" });
  await view.rerender(<Avatar name="Linh Trần" uri="" />);
  expect(photo()).toBeNull();
});
