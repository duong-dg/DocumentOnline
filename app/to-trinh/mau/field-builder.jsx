"use client";

import { useRef, useState } from "react";

export default function FieldBuilder({initial,types,limit}) {
  const nextId = useRef(initial.length);
  const [fields,setFields] = useState(()=>initial.map((field,key)=>({...field,key,choices:field.options?.join("\n") ?? ""})));
  const update = (key,changes) => setFields(current=>current.map(field=>field.key === key ? {...field,...changes} : field));
  const add = () => {
    const key = nextId.current++;
    setFields(current=>current.length < limit ? [...current,{key,label:"",type:"text",required:false,choices:""}] : current);
  };
  const definition = fields.map(({label,type,required,choices})=>({
    label,type,required,...(type === "choice" ? {options:choices.split(/\r?\n/).map(option=>option.trim()).filter(Boolean)} : {})
  }));
  return <details className="admin-action">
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
  </details>;
}
