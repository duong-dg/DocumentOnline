import { fieldChoices } from "../../lib/proposal-fields.mjs";

export function ProposalFieldInputs({fields=[],values=[]}) {
  if (!fields.length) return null;
  return <fieldset className="check-set proposal-custom-inputs">
    <legend>Thông tin theo mẫu</legend>
    <input type="hidden" name="custom_fields_present" value="1" />
    {fields.map((field,index)=>{
      const name = "custom_"+index;
      const value = values[index] ?? "";
      return <label key={index}>
        <span>{field.label}{field.required && <span className="muted"> · Bắt buộc khi gửi</span>}</span>
        {["choice","yesno"].includes(field.type) ? <select name={name} defaultValue={value}>
          <option value="">Chọn một mục</option>
          {fieldChoices(field).map(option=><option key={option} value={option}>{option}</option>)}
        </select> : field.type === "long" ? <textarea name={name} rows={3} maxLength={2000} defaultValue={value} /> :
          <input name={name} type={field.type === "date" ? "date" : field.type === "number" ? "number" : "text"}
            step={field.type === "number" ? "any" : undefined} maxLength={field.type === "text" ? 200 : undefined} defaultValue={value} />}
      </label>;
    })}
  </fieldset>;
}

export function ProposalFieldValues({fields=[],values=[]}) {
  if (!fields.length) return null;
  return <dl className="proposal-custom-values">
    {fields.map((field,index)=><div key={index}>
      <dt>{field.label}</dt><dd className="proposal-copy">{values[index] || "—"}</dd>
    </div>)}
  </dl>;
}
