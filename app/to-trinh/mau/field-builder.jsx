"use client";

import { useRef, useState } from "react";

export default function FieldBuilder({initial,types,limit,initialRules,reviewers,operators}) {
  const nextId = useRef(initial.length);
  const nextRuleId = useRef(initialRules.length);
  const [fields,setFields] = useState(()=>initial.map((field,key)=>({...field,key,choices:field.options?.join("\n") ?? ""})));
  const [rules,setRules] = useState(()=>initialRules.map((rule,key)=>({...rule,key,fieldKey:rule.field})));
  const update = (key,changes) => setFields(current=>current.map(field=>field.key === key ? {...field,...changes} : field));
  const updateRule = (key,changes) => setRules(current=>current.map(rule=>rule.key === key ? {...rule,...changes} : rule));
  const add = () => {
    const key = nextId.current++;
    setFields(current=>current.length < limit ? [...current,{key,label:"",type:"text",required:false,choices:""}] : current);
  };
  const definition = fields.map(({label,type,required,choices})=>({
    label,type,required,...(type === "choice" ? {options:choices.split(/\r?\n/).map(option=>option.trim()).filter(Boolean)} : {})
  }));
  const numericFields = fields.filter(field=>field.type === "number" && field.required);
  const rulesDefinition = rules.map(({fieldKey,operator,threshold,reviewer})=>({
    field:fields.findIndex(field=>field.key === fieldKey),operator,threshold:threshold.trim(),reviewer
  }));
  function addRule() {
    const key = nextRuleId.current++;
    setRules(current=>[...current,{key,fieldKey:numericFields[0].key,operator:"gte",threshold:"",reviewer:""}]);
  }
  return <>
    <details className="admin-action">
    <summary>Trường nhập liệu ({fields.length})</summary>
    <div className="admin-action-body stack">
      <input type="hidden" name="template_fields" value={JSON.stringify(definition)} />
      {fields.map(field=><fieldset className="check-set template-field" key={field.key}>
        <legend>Trường {fields.indexOf(field)+1}</legend>
        <label>Tên trường<input value={field.label} maxLength={100} required onChange={event=>update(field.key,{label:event.target.value})} /></label>
        <label>Kiểu dữ liệu<select value={field.type} onChange={event=>update(field.key,{type:event.target.value})}>
          {Object.entries(types).map(([value,label])=><option value={value} key={value}>{label}</option>)}
        </select></label>
        {field.type === "choice" && <label>Các lựa chọn, mỗi dòng một mục
          <textarea rows={4} required maxLength={1620} value={field.choices} onChange={event=>update(field.key,{choices:event.target.value})} />
        </label>}
        <div className="actions">
          <label className="permission"><input type="checkbox" checked={field.required}
            onChange={event=>update(field.key,{required:event.target.checked})} /> Bắt buộc khi gửi duyệt</label>
          <button type="button" className="compact" onClick={()=>setFields(current=>current.filter(item=>item.key!==field.key))}>Gỡ trường</button>
        </div>
      </fieldset>)}
      <button type="button" onClick={add} disabled={fields.length>=limit}>Thêm trường</button>
    </div>
    </details>
    <details className="admin-action" open={rules.length > 0 || undefined}>
      <summary>Cấp duyệt theo điều kiện ({rules.length})</summary>
      <div className="admin-action-body stack">
        <input type="hidden" name="review_conditions" value={JSON.stringify(rulesDefinition)} />
        <p className="muted">Bật khóa luồng và chọn ít nhất một cấp duyệt luôn có. Các cấp khớp điều kiện được nối sau theo thứ tự bên dưới.</p>
        {rules.map((rule,index)=><fieldset className="check-set template-field" key={rule.key}>
          <legend>Điều kiện {index+1}</legend>
          <label>Trường số bắt buộc<select value={numericFields.some(field=>field.key === rule.fieldKey) ? String(rule.fieldKey) : ""}
            onChange={event=>updateRule(rule.key,{fieldKey:event.target.value === "" ? null : Number(event.target.value)})}>
            <option value="">Chọn trường số</option>
            {numericFields.map(field=><option key={field.key} value={field.key}>{field.label || "Trường chưa có tên"}</option>)}
          </select></label>
          <label>So sánh<select value={rule.operator} onChange={event=>updateRule(rule.key,{operator:event.target.value})}>
            {Object.entries(operators).map(([value,label])=><option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Ngưỡng<input inputMode="decimal" maxLength={24} value={rule.threshold}
            onChange={event=>updateRule(rule.key,{threshold:event.target.value})} /></label>
          <label>Thêm người duyệt<select value={rule.reviewer} onChange={event=>updateRule(rule.key,{reviewer:event.target.value})}>
            <option value="">Chọn người duyệt</option>
            {rule.reviewer && !reviewers.some(person=>person.id === rule.reviewer) && <option value={rule.reviewer}>Tài khoản không còn khả dụng</option>}
            {reviewers.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
          </select></label>
          <button type="button" className="compact" onClick={()=>setRules(current=>current.filter(item=>item.key!==rule.key))}>Gỡ điều kiện</button>
        </fieldset>)}
        {!numericFields.length && <p className="muted">Thêm một trường kiểu Số và bật “Bắt buộc khi gửi duyệt” để tạo điều kiện.</p>}
        <button type="button" onClick={addRule} disabled={!numericFields.length || rules.length>=7}>Thêm điều kiện</button>
      </div>
    </details>
  </>;
}
