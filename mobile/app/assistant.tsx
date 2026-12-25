import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { AssistantScreen } from "../src/assistant/AssistantScreen";

export default function AssistantRoute() {
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  return focused ? <AssistantScreen /> : null;
}
