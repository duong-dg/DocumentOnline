"use client";

import { useState } from "react";

export default function ReviewerPicker({reviewers,initial,limit,required,departmentLead}) {
  const [selected,setSelected] = useState(initial);
  const [adding,setAdding] = useState(false);
  const names = new Map(reviewers.map(person=>[person.id,person.name]));
  const available = reviewers.filter(person=>person.id !== departmentLead?.id && !selected.includes(person.id));
  const ordered = departmentLead ? [departmentLead.id,...selected] : selected;
  return <div className="proposal-review-picker stack">
    <input type="hidden" name="reviewer" value={ordered[0] ?? ""} />
    {ordered.slice(1).map((person,index)=><input key={person} type="hidden" name={index === 0 ? "second_reviewer" : "reviewer_next"} value={person} />)}
    {ordered.length > 0 && <ul aria-label="Thứ tự duyệt">
      {departmentLead && <li><span>{departmentLead.name} <small>· Theo phòng ban</small></span></li>}
      {selected.map(person=><li key={person}>
        <span>{names.get(person) ?? "Tài khoản không còn khả dụng"}</span>
        <button type="button" className="secondary compact" aria-label={`Bỏ ${names.get(person) ?? "tài khoản khỏi luồng duyệt"}`}
          onClick={()=>setSelected(selected.filter(value=>value!==person))}>Bỏ</button>
      </li>)}
    </ul>}
    {ordered.length > 1 && <small>Người được thêm trước sẽ duyệt trước.</small>}
    {required && ordered.length === 0 && <small>Cần chọn người duyệt để lưu tờ trình.</small>}
    {ordered.length < limit && available.length > 0 && <>
      {!adding && <div><button type="button" className="secondary" onClick={()=>setAdding(true)}>Thêm người duyệt</button></div>}
      <div hidden={!adding}><label>Chọn người duyệt<select ref={input=>{if (adding) input?.focus();}} value="" onChange={event=>{
        setSelected([...selected,event.target.value]);
        setAdding(false);
      }}>
        <option value="" disabled>Chọn người duyệt</option>
        {available.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
      </select></label></div>
    </>}
  </div>;
}
