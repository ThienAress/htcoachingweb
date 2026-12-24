import { render, screen } from "@testing-library/react-native";
import { ArtText, Text } from "../Text";

const nbsp = "\u00a0";
const shown = (id: string) => [screen.getByTestId(id).props.children].flat().join("");

it("số và đơn vị luôn đi cùng nhau khi xuống dòng", async () => {
  const grams = 150;
  await render(
    <>
      <Text testID="chuỗi">Mức tạ cao nhất: 40 kg, nghỉ 90 giây</Text>
      <Text testID="ghép">Đạm {grams} g, tinh bột {1.5} g{null}{false}</Text>
      <Text testID="mỗi">Năng lượng 1.140 / 2.000 kcal mỗi ngày</Text>
      <Text testID="chữ">Còn 4 giảng viên, 2 kgm và 12 gói</Text>
      <Text testID="lồng">Cao <Text testID="trong">170 cm</Text></Text>
    </>,
  );
  expect(shown("chuỗi")).toBe("Mức tạ cao nhất: 40" + nbsp + "kg, nghỉ 90" + nbsp + "giây");
  expect(shown("ghép")).toBe("Đạm 150" + nbsp + "g, tinh bột 1.5" + nbsp + "g");
  expect(shown("mỗi")).toBe("Năng lượng 1.140 / 2.000" + nbsp + "kcal mỗi ngày");
  expect(shown("chữ")).toBe("Còn 4 giảng viên, 2 kgm và 12 gói");
  expect(shown("trong")).toBe("170" + nbsp + "cm");
  expect(screen.getByText("Đạm 150 g, tinh bột 1.5 g")).toBeTruthy();
});

it("chữ trong hình minh họa giữ nguyên", async () => {
  await render(<ArtText testID="hình">40 kg</ArtText>);
  expect(shown("hình")).toBe("40 kg");
});
