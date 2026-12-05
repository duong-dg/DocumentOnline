"use client";

import { useState } from "react";
import { searchKey } from "../../lib/search.mjs";

export default function AssigneePicker({people,initialAssignee=""}) {
  const [term,setTerm] = useState("");
  const [selected,setSelected] = useState(initialAssignee);
  const needle = searchKey(term);
  const matches = people.filter(person=>person.id === selected || searchKey(person.name).includes(needle));
  return <div className="stack">
    <label>Tìm nhân viên<input type="search" placeholder="Tên, tên đăng nhập hoặc chức vụ" value={term}
      onChange={event=>setTerm(event.target.value)} onKeyDown={event=>{
        if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
      }} /></label>
    <label>Người thực hiện<select name="assignee" required value={selected} onChange={event=>setSelected(event.target.value)}>
      <option value="" disabled>Chọn người thực hiện</option>
      {matches.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
    </select></label>
    {!matches.length && <small role="status">Không tìm thấy nhân viên phù hợp.</small>}
  </div>;
}
