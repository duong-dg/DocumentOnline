import { proposalPriorities } from "../../lib/proposal-priority.mjs";

export function ProposalPrioritySelect({value="",filter=false}) {
  return <select name="priority" aria-label="Mức ưu tiên" defaultValue={value}>
    {filter && <option value="">Tất cả mức ưu tiên</option>}
    {Object.entries(proposalPriorities).map(([key,label])=><option key={key} value={key}>{label}</option>)}
  </select>;
}

export function ProposalPriorityBadge({priority}) {
  return <span className={`proposal-priority priority-${priority}`}>{proposalPriorities[priority]}</span>;
}
