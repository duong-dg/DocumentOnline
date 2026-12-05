import { commentWorkTask,createWorkTask,editWorkTask,updateWorkTask } from "./work-tasks.mjs";

export const workTaskActions = Object.freeze({
  "work-task-create":createWorkTask,
  "work-task-status":updateWorkTask,
  "work-task-edit":editWorkTask,
  "work-task-comment":commentWorkTask
});
