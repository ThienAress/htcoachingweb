import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { font, useTheme } from "../theme";
import { Text } from "../ui/Text";
import { readAnswer } from "./readAnswer";

/** Câu trả lời có đầu mục to và đậm, danh sách thụt đầu dòng. */
export function AnswerText({ text }: { text: string }) {
  const c = useTheme();
  const blocks = useMemo(() => readAnswer(text), [text]);
  return (
    <View style={styles.answer}>
      {blocks.map(({ kind, spans, mark, deep }, index) => {
        const heading = kind === "title" || kind === "label";
        const body = (
          <Text key={index} selectable accessibilityRole={heading ? "header" : undefined}
            style={[heading ? styles[kind] : styles.body, { color: c.text }, kind === "title" && index > 0 && styles.section]}>
            {spans.map((span, part) => span.bold && !heading
              ? <Text key={part} style={styles.strong}>{span.text}</Text> : span.text)}
          </Text>
        );
        if (kind !== "bullet" && kind !== "step") return body;
        return (
          <View key={index} style={[styles.item, deep && styles.deep]}>
            {kind === "step" ? <Text style={[styles.body, styles.number, { color: c.text }]}>{mark}</Text>
              : <View style={[styles.dot, { backgroundColor: deep ? c.steel : c.brand }]} />}
            <View style={styles.line}>{body}</View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  answer: { gap: 8 },
  title: { fontFamily: font.bold, fontSize: 19, lineHeight: 27 },
  section: { marginTop: 12 },
  label: { fontFamily: font.bold, fontSize: 16, lineHeight: 25, marginTop: 4 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 25 },
  strong: { fontFamily: font.bold, fontSize: 16, lineHeight: 25 },
  item: { flexDirection: "row", gap: 10 },
  deep: { paddingLeft: 18 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 10, marginLeft: 2 },
  number: { fontFamily: font.semibold, minWidth: 20 },
  line: { flex: 1, minWidth: 0 },
});
