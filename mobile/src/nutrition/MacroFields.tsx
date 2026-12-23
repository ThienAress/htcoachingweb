import { View, useWindowDimensions } from "react-native";
import { Field } from "../meals/fields";
import { layout } from "../ui/QueryContent";
import { nutrientLabels, type MacroForm } from "./targets";

type Props = { form: MacroForm; disabled?: boolean; onChange: (value: MacroForm) => void };
export function MacroFields({ form, disabled, onChange }: Props) {
  const { fontScale } = useWindowDimensions();
  return (
    <View style={layout.row}>
      {(Object.keys(nutrientLabels) as (keyof MacroForm)[]).map(key => (
        <Field key={key} containerStyle={{ flexBasis: 104 * fontScale, flexGrow: 1 }} label={nutrientLabels[key]} value={form[key]} maxLength={7} keyboardType="decimal-pad"
          editable={!disabled} onChangeText={text => onChange({ ...form, [key]: text })} />
      ))}
    </View>
  );
}
