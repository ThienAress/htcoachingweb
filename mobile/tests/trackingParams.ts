import { useState } from "react";

type Params = Record<string, string>;

// Trên mỗi màn thử nghiệm, mô phỏng cách Expo Router cập nhật một phần tham số.
export function trackingParams(initial: () => Params) {
  let update: (params: Params) => void;
  return {
    useLocalSearchParams() {
      const [params, setParams] = useState(initial);
      update = next => setParams(previous => ({ ...previous, ...next }));
      return params;
    },
    router: { setParams: (params: Params) => update(params) },
  };
}
