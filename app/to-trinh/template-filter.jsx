import { standaloneProposalLabel } from "../../lib/proposal-filters.mjs";

export function ProposalTemplateSelect({value,options}) {
  const missing = value && value !== "blank" && !options.some(option=>option.id === value);
  return <select name="template" aria-label="Mẫu tờ trình" defaultValue={value}>
    <option value="">Tất cả mẫu tờ trình</option>
    <option value="blank">{standaloneProposalLabel}</option>
    {missing && <option value={value}>Mẫu đã chọn</option>}
    {options.map(option=><option key={option.id} value={option.id}>{option.name}</option>)}
  </select>;
}
