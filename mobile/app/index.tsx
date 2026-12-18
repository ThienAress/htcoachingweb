import CalendarDays from "lucide-react-native/icons/calendar-days";
import { Feature } from "../src/ui/Feature";

export default function Today() {
  return (
    <Feature title="Hôm nay" icon={CalendarDays}>
      HT Coaching đang đưa lịch hoạt động hằng ngày lên ứng dụng.
    </Feature>
  );
}
