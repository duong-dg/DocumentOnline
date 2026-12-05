import { taskStatuses } from "../../lib/work-tasks.mjs";

const dateLabel = new Intl.DateTimeFormat("vi-VN",{dateStyle:"medium",timeZone:"Asia/Ho_Chi_Minh"});
const tone = {pending:"draft",in_progress:"submitted",completed:"approved"};
export const dueDate = value => dateLabel.format(new Date(value+"T00:00:00Z"));

export function TaskStatus({task}) {
  return <span className={`proposal-status status-${tone[task.status]}`}>{taskStatuses[task.status]}</span>;
}
