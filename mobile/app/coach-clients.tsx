import { CoachClients } from "../src/coach/CoachClients";
import { useClientScreenVisible } from "../src/ui/useClientScreenVisible";

export default function CoachClientsRoute() {
  return useClientScreenVisible() ? <CoachClients /> : null;
}
